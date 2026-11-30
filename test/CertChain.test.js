const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

// Carga horária com 2 casas decimais (mesmo formato de decimals() = 2 da Atividade 10)
const horas = (h) => ethers.parseUnits(String(h), 2); // horas(4) = 400, horas(1.5) = 150
const DATA = 1764633600; // 02/12/2025

describe("CertChain", function () {
  async function deployFixture() {
    const [organizador, aluno1, aluno2, aluno3, outro] = await ethers.getSigners();
    const factory = await ethers.deployContract("EventFactory");
    return { factory, organizador, aluno1, aluno2, aluno3, outro };
  }

  async function eventoCriadoFixture() {
    const ctx = await deployFixture();
    const tx = await ctx.factory.createEvent("Semana de Blockchain", DATA, horas(4));
    await tx.wait();
    const [endereco] = await ctx.factory.getEvents();
    const evento = await ethers.getContractAt("AcademicEvent", endereco);
    return { ...ctx, evento };
  }

  async function eventoEncerradoFixture() {
    const ctx = await eventoCriadoFixture();
    await ctx.evento.registerAttendance(ctx.aluno1.address);
    await ctx.evento.registerAttendance(ctx.aluno2.address);
    await ctx.evento.finishEvent();
    return ctx;
  }

  describe("Decimais (formato da professora)", function () {
    it("decimals() retorna 2 na factory e no evento", async function () {
      const { factory, evento } = await loadFixture(eventoCriadoFixture);
      expect(await factory.decimals()).to.equal(2);
      expect(await evento.decimals()).to.equal(2);
    });

    it("guarda a carga horária com 2 casas decimais (4 h = 400, 1,5 h = 150)", async function () {
      const { factory, evento } = await loadFixture(eventoCriadoFixture);
      expect(await evento.workload()).to.equal(400);
      await factory.createEvent("Minicurso de Solidity", DATA, horas(1.5));
      const eventos = await factory.getEvents();
      const minicurso = await ethers.getContractAt("AcademicEvent", eventos[1]);
      expect(await minicurso.workload()).to.equal(150);
      expect(ethers.formatUnits(await minicurso.workload(), 2)).to.equal("1.5");
    });
  });

  describe("EventFactory: criação de contratos", function () {
    it("cria um novo contrato AcademicEvent e emite EventCreated", async function () {
      const { factory, organizador } = await loadFixture(deployFixture);
      await expect(factory.createEvent("Semana de Blockchain", DATA, horas(4)))
        .to.emit(factory, "EventCreated")
        .withArgs(ethers.isAddress, organizador.address, "Semana de Blockchain", DATA, 400);

      const [endereco] = await factory.getEvents();
      expect(await factory.isEvent(endereco)).to.equal(true);
      expect(await factory.getEventsCount()).to.equal(1);

      const evento = await ethers.getContractAt("AcademicEvent", endereco);
      expect(await evento.factory()).to.equal(await factory.getAddress());
      expect(await evento.organizer()).to.equal(organizador.address);
      expect(await evento.name()).to.equal("Semana de Blockchain");
    });

    it("lista os eventos por organizador", async function () {
      const { factory, organizador, outro } = await loadFixture(deployFixture);
      await factory.createEvent("Evento A", DATA, horas(2));
      await factory.connect(outro).createEvent("Evento B", DATA, horas(3));
      await factory.createEvent("Evento C", DATA, horas(1));
      expect(await factory.getEventsByOrganizer(organizador.address)).to.have.length(2);
      expect(await factory.getEventsByOrganizer(outro.address)).to.have.length(1);
    });

    it("modifier validEventData: rejeita nome vazio, data zero e carga horária inválida", async function () {
      const { factory } = await loadFixture(deployFixture);
      await expect(factory.createEvent("", DATA, horas(4))).to.be.revertedWith("Nome do evento obrigatorio");
      await expect(factory.createEvent("X", 0, horas(4))).to.be.revertedWith("Data invalida");
      await expect(factory.createEvent("X", DATA, 0)).to.be.revertedWith("Carga horaria invalida");
      await expect(factory.createEvent("X", DATA, horas(1000.01))).to.be.revertedWith("Carga horaria invalida");
    });
  });

  describe("AcademicEvent: presença", function () {
    it("registra presença e emite AttendanceRegistered", async function () {
      const { evento, aluno1 } = await loadFixture(eventoCriadoFixture);
      await expect(evento.registerAttendance(aluno1.address))
        .to.emit(evento, "AttendanceRegistered")
        .withArgs(aluno1.address);
      expect(await evento.attended(aluno1.address)).to.equal(true);
      expect(await evento.getAttendees()).to.deep.equal([aluno1.address]);
    });

    it("registra várias presenças de uma vez, ignorando repetidas", async function () {
      const { evento, aluno1, aluno2 } = await loadFixture(eventoCriadoFixture);
      await evento.registerAttendanceBatch([aluno1.address, aluno2.address, aluno1.address]);
      expect(await evento.getAttendees()).to.deep.equal([aluno1.address, aluno2.address]);
    });

    it("modifier onlyOrganizer: só o organizador registra presença", async function () {
      const { evento, aluno1, outro } = await loadFixture(eventoCriadoFixture);
      await expect(evento.connect(outro).registerAttendance(aluno1.address)).to.be.revertedWith(
        "Apenas o organizador pode executar"
      );
    });

    it("não aceita presença repetida nem endereço zero", async function () {
      const { evento, aluno1 } = await loadFixture(eventoCriadoFixture);
      await evento.registerAttendance(aluno1.address);
      await expect(evento.registerAttendance(aluno1.address)).to.be.revertedWith("Presenca ja registrada");
      await expect(evento.registerAttendance(ethers.ZeroAddress)).to.be.revertedWith("Endereco invalido");
    });

    it("modifier eventOpen: não registra presença depois de encerrado", async function () {
      const { evento, aluno3 } = await loadFixture(eventoEncerradoFixture);
      await expect(evento.registerAttendance(aluno3.address)).to.be.revertedWith("Evento ja encerrado");
      await expect(evento.finishEvent()).to.be.revertedWith("Evento ja encerrado");
    });

    it("encerra o evento e emite EventFinished", async function () {
      const { evento, aluno1 } = await loadFixture(eventoCriadoFixture);
      await evento.registerAttendance(aluno1.address);
      await expect(evento.finishEvent()).to.emit(evento, "EventFinished").withArgs(1);
      expect(await evento.finished()).to.equal(true);
    });
  });

  describe("AcademicEvent: certificados", function () {
    it("emite certificado e dispara CertificateIssued com a carga horária", async function () {
      const { evento, aluno1 } = await loadFixture(eventoEncerradoFixture);
      await expect(evento.issueCertificate(aluno1.address))
        .to.emit(evento, "CertificateIssued")
        .withArgs(aluno1.address, 400);
      expect(await evento.hasValidCertificate(aluno1.address)).to.equal(true);
      expect(await evento.certificatesIssued()).to.equal(1);
    });

    it("modifier eventFinished: não emite antes de encerrar o evento", async function () {
      const { evento, aluno1 } = await loadFixture(eventoCriadoFixture);
      await evento.registerAttendance(aluno1.address);
      await expect(evento.issueCertificate(aluno1.address)).to.be.revertedWith("Evento ainda nao encerrado");
    });

    it("modifier onlyAttendee: não emite para quem não teve presença", async function () {
      const { evento, aluno3 } = await loadFixture(eventoEncerradoFixture);
      await expect(evento.issueCertificate(aluno3.address)).to.be.revertedWith("Aluno sem presenca registrada");
    });

    it("modifier notAlreadyIssued: não emite duas vezes", async function () {
      const { evento, aluno1 } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);
      await expect(evento.issueCertificate(aluno1.address)).to.be.revertedWith("Certificado ja emitido");
    });

    it("modifier onlyOrganizer: outra conta não emite certificado", async function () {
      const { evento, aluno1, outro } = await loadFixture(eventoEncerradoFixture);
      await expect(evento.connect(outro).issueCertificate(aluno1.address)).to.be.revertedWith(
        "Apenas o organizador pode executar"
      );
    });

    it("emite para todos os presentes de uma vez", async function () {
      const { evento, aluno1, aluno2 } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);
      await expect(evento.issueAllCertificates())
        .to.emit(evento, "CertificateIssued")
        .withArgs(aluno2.address, 400);
      expect(await evento.certificatesIssued()).to.equal(2);
    });
  });

  describe("Factory chamando os contratos criados por ela", function () {
    it("getCertificatesOf e totalWorkloadOf consultam todos os eventos", async function () {
      const { factory, evento, aluno1, aluno2 } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);

      await factory.createEvent("Minicurso de Solidity", DATA, horas(1.5));
      const minicurso = await ethers.getContractAt("AcademicEvent", (await factory.getEvents())[1]);
      await minicurso.registerAttendance(aluno1.address);
      await minicurso.finishEvent();
      await minicurso.issueCertificate(aluno1.address);

      expect(await factory.getCertificatesOf(aluno1.address)).to.deep.equal([
        await evento.getAddress(),
        await minicurso.getAddress(),
      ]);
      expect(await factory.totalWorkloadOf(aluno1.address)).to.equal(550); // 4,00 + 1,50 = 5,50 h
      expect(await factory.getCertificatesOf(aluno2.address)).to.deep.equal([]);
    });

    it("revokeCertificate: a factory chama AcademicEvent.revoke() e o evento emite CertificateRevoked", async function () {
      const { factory, evento, organizador, aluno1 } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);

      await expect(factory.revokeCertificate(await evento.getAddress(), aluno1.address, "Emitido por engano"))
        .to.emit(evento, "CertificateRevoked")
        .withArgs(aluno1.address, "Emitido por engano")
        .and.to.emit(factory, "RevocationRequested")
        .withArgs(await evento.getAddress(), aluno1.address, organizador.address);

      expect(await evento.hasValidCertificate(aluno1.address)).to.equal(false);
      expect(await factory.getCertificatesOf(aluno1.address)).to.deep.equal([]);
      expect(await factory.totalWorkloadOf(aluno1.address)).to.equal(0);
    });

    it("modifier onlyFactory: ninguém chama revoke() direto no evento, nem o organizador", async function () {
      const { evento, aluno1 } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);
      await expect(evento.revoke(aluno1.address, "x")).to.be.revertedWith("Apenas a factory pode executar");
    });

    it("modifier onlyEventOrganizer: só o organizador do evento pede a revogação", async function () {
      const { factory, evento, aluno1, outro } = await loadFixture(eventoEncerradoFixture);
      await evento.issueCertificate(aluno1.address);
      await expect(
        factory.connect(outro).revokeCertificate(await evento.getAddress(), aluno1.address, "x")
      ).to.be.revertedWith("Apenas o organizador do evento");
    });

    it("modifier onlyKnownEvent: recusa contratos que não foram criados pela factory", async function () {
      const { factory, aluno1 } = await loadFixture(eventoEncerradoFixture);
      await expect(factory.revokeCertificate(aluno1.address, aluno1.address, "x")).to.be.revertedWith(
        "Evento nao criado por esta factory"
      );
    });

    it("não revoga certificado inexistente nem revoga duas vezes", async function () {
      const { factory, evento, aluno1, aluno2 } = await loadFixture(eventoEncerradoFixture);
      const addr = await evento.getAddress();
      await expect(factory.revokeCertificate(addr, aluno2.address, "x")).to.be.revertedWith(
        "Aluno nao possui certificado"
      );
      await evento.issueCertificate(aluno1.address);
      await factory.revokeCertificate(addr, aluno1.address, "x");
      await expect(factory.revokeCertificate(addr, aluno1.address, "x")).to.be.revertedWith(
        "Certificado ja revogado"
      );
    });
  });
});
