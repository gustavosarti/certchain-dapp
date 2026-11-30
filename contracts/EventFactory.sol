// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./AcademicEvent.sol";

/// @title EventFactory
/// @notice Contrato principal do CertChain. Funciona como Contract Factory:
///         - cria um novo contrato AcademicEvent para cada evento cadastrado;
///         - interage com os contratos que criou: consulta os certificados de um aluno
///           em todos os eventos e repassa a revogação de certificados (AcademicEvent.revoke).
contract EventFactory {
    uint8 public constant WORKLOAD_DECIMALS = 2;
    uint32 public constant MAX_WORKLOAD = 100000; // 1000,00 horas

    address[] private events;
    mapping(address => bool) public isEvent;
    mapping(address => address[]) private eventsByOrganizer;

    event EventCreated(
        address indexed eventAddress,
        address indexed organizer,
        string name,
        uint64 date,
        uint32 workload
    );
    event RevocationRequested(address indexed eventAddress, address indexed student, address indexed organizer);

    // ---------------------------------------------------------------- modifiers

    modifier validEventData(string calldata _name, uint64 _date, uint32 _workload) {
        require(bytes(_name).length > 0, "Nome do evento obrigatorio");
        require(_date > 0, "Data invalida");
        require(_workload > 0 && _workload <= MAX_WORKLOAD, "Carga horaria invalida");
        _;
    }

    modifier onlyKnownEvent(address eventAddress) {
        require(isEvent[eventAddress], "Evento nao criado por esta factory");
        _;
    }

    modifier onlyEventOrganizer(address eventAddress) {
        require(AcademicEvent(eventAddress).organizer() == msg.sender, "Apenas o organizador do evento");
        _;
    }

    /// @notice Mesmo formato pedido pela professora: decimals() retorna 2.
    function decimals() external pure returns (uint8) {
        return WORKLOAD_DECIMALS;
    }

    // ------------------------------------------------------------------ factory

    /// @notice Cria um novo evento (novo contrato AcademicEvent). Quem chama vira o organizador.
    /// @param _workload carga horária com 2 casas decimais (ex.: 150 = 1,50 h)
    function createEvent(string calldata _name, uint64 _date, uint32 _workload)
        external
        validEventData(_name, _date, _workload)
        returns (address)
    {
        AcademicEvent ev = new AcademicEvent(msg.sender, _name, _date, _workload);
        address addr = address(ev);
        events.push(addr);
        isEvent[addr] = true;
        eventsByOrganizer[msg.sender].push(addr);
        emit EventCreated(addr, msg.sender, _name, _date, _workload);
        return addr;
    }

    // ------------------------------------------- chamadas aos contratos filhos

    /// @notice Revoga o certificado de um aluno. A factory chama AcademicEvent.revoke(),
    ///         que só aceita chamadas vindas da própria factory (modifier onlyFactory).
    function revokeCertificate(address eventAddress, address student, string calldata reason)
        external
        onlyKnownEvent(eventAddress)
        onlyEventOrganizer(eventAddress)
    {
        AcademicEvent(eventAddress).revoke(student, reason);
        emit RevocationRequested(eventAddress, student, msg.sender);
    }

    /// @notice Lista os eventos em que o aluno possui certificado válido,
    ///         consultando cada contrato AcademicEvent criado pela factory.
    function getCertificatesOf(address student) public view returns (address[] memory) {
        uint256 count = 0;
        for (uint256 i = 0; i < events.length; i++) {
            if (AcademicEvent(events[i]).hasValidCertificate(student)) count++;
        }
        address[] memory result = new address[](count);
        uint256 j = 0;
        for (uint256 i = 0; i < events.length; i++) {
            if (AcademicEvent(events[i]).hasValidCertificate(student)) result[j++] = events[i];
        }
        return result;
    }

    /// @notice Soma da carga horária de todos os certificados válidos do aluno (2 casas decimais).
    function totalWorkloadOf(address student) external view returns (uint256 total) {
        for (uint256 i = 0; i < events.length; i++) {
            AcademicEvent ev = AcademicEvent(events[i]);
            if (ev.hasValidCertificate(student)) total += ev.workload();
        }
    }

    // ---------------------------------------------------------------- leitura

    function getEvents() external view returns (address[] memory) {
        return events;
    }

    function getEventsCount() external view returns (uint256) {
        return events.length;
    }

    function getEventsByOrganizer(address organizer) external view returns (address[] memory) {
        return eventsByOrganizer[organizer];
    }
}
