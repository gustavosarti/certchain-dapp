// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title AcademicEvent
/// @notice Um evento acadêmico (palestra, minicurso, semana acadêmica...).
///         Cada evento é um contrato próprio, criado pela EventFactory.
///         O organizador registra presenças, encerra o evento e emite os certificados.
///         A revogação de um certificado só pode ser feita pela EventFactory.
contract AcademicEvent {
    /// @notice Casas decimais da carga horária (mesmo formato da Atividade 10: decimals() = 2).
    ///         Ex.: workload = 150 significa 1,50 hora; workload = 400 significa 4,00 horas.
    uint8 public constant WORKLOAD_DECIMALS = 2;

    address public immutable factory;
    address public immutable organizer;
    string public name;
    uint64 public date; // timestamp (segundos) da data do evento
    uint32 public workload; // carga horária com 2 casas decimais
    bool public finished;

    address[] private attendees;
    mapping(address => bool) public attended;
    mapping(address => bool) public certified;
    mapping(address => bool) public revoked;
    uint256 public certificatesIssued;

    event AttendanceRegistered(address indexed student);
    event EventFinished(uint256 totalAttendees);
    event CertificateIssued(address indexed student, uint32 workload);
    event CertificateRevoked(address indexed student, string reason);

    // ---------------------------------------------------------------- modifiers

    modifier onlyFactory() {
        require(msg.sender == factory, "Apenas a factory pode executar");
        _;
    }

    modifier onlyOrganizer() {
        require(msg.sender == organizer, "Apenas o organizador pode executar");
        _;
    }

    modifier eventOpen() {
        require(!finished, "Evento ja encerrado");
        _;
    }

    modifier eventFinished() {
        require(finished, "Evento ainda nao encerrado");
        _;
    }

    modifier validStudent(address student) {
        require(student != address(0), "Endereco invalido");
        _;
    }

    modifier onlyAttendee(address student) {
        require(attended[student], "Aluno sem presenca registrada");
        _;
    }

    modifier notAlreadyIssued(address student) {
        require(!certified[student], "Certificado ja emitido");
        _;
    }

    // -------------------------------------------------------------- construtor

    constructor(address _organizer, string memory _name, uint64 _date, uint32 _workload) {
        factory = msg.sender;
        organizer = _organizer;
        name = _name;
        date = _date;
        workload = _workload;
    }

    /// @notice Mesmo formato pedido pela professora para tokens: decimals() retorna 2.
    function decimals() external pure returns (uint8) {
        return WORKLOAD_DECIMALS;
    }

    // ---------------------------------------------------------------- presença

    function registerAttendance(address student)
        public
        onlyOrganizer
        eventOpen
        validStudent(student)
    {
        require(!attended[student], "Presenca ja registrada");
        attended[student] = true;
        attendees.push(student);
        emit AttendanceRegistered(student);
    }

    /// @notice Registra várias presenças numa só transação (ignora repetidas).
    function registerAttendanceBatch(address[] calldata students) external onlyOrganizer eventOpen {
        for (uint256 i = 0; i < students.length; i++) {
            address s = students[i];
            if (s != address(0) && !attended[s]) {
                attended[s] = true;
                attendees.push(s);
                emit AttendanceRegistered(s);
            }
        }
    }

    function finishEvent() external onlyOrganizer eventOpen {
        finished = true;
        emit EventFinished(attendees.length);
    }

    // ------------------------------------------------------------ certificados

    function issueCertificate(address student)
        public
        onlyOrganizer
        eventFinished
        onlyAttendee(student)
        notAlreadyIssued(student)
    {
        certified[student] = true;
        certificatesIssued++;
        emit CertificateIssued(student, workload);
    }

    /// @notice Emite certificado para todos os presentes que ainda não receberam.
    function issueAllCertificates() external onlyOrganizer eventFinished {
        for (uint256 i = 0; i < attendees.length; i++) {
            address s = attendees[i];
            if (!certified[s]) {
                certified[s] = true;
                certificatesIssued++;
                emit CertificateIssued(s, workload);
            }
        }
    }

    /// @notice Revoga um certificado. Só a EventFactory chama esta função
    ///         (o organizador pede a revogação pela factory).
    function revoke(address student, string calldata reason) external onlyFactory {
        require(certified[student], "Aluno nao possui certificado");
        require(!revoked[student], "Certificado ja revogado");
        revoked[student] = true;
        emit CertificateRevoked(student, reason);
    }

    // ---------------------------------------------------------------- leitura

    function hasValidCertificate(address student) external view returns (bool) {
        return certified[student] && !revoked[student];
    }

    function getAttendees() external view returns (address[] memory) {
        return attendees;
    }

    function getInfo()
        external
        view
        returns (
            address _organizer,
            string memory _name,
            uint64 _date,
            uint32 _workload,
            bool _finished,
            uint256 _attendees,
            uint256 _certificates
        )
    {
        return (organizer, name, date, workload, finished, attendees.length, certificatesIssued);
    }
}
