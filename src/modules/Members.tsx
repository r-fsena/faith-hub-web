import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import './Members.css';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { getAuthHeaders } from '../services/apiClient';
import { MemberTimeline360Modal } from '../components/MemberTimeline360Modal';
import { CANONICAL_ROLES, canAssignRole, getRoleLabel, isCanonicalRole, normalizeRole } from '../config/userRoles';

// Icons used in Members module
const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
);
const MoreVerticalIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/></svg>
);
const UserPlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
);
const EditIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
);
const BanIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
);
const CheckCircleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
);
const SendIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
);

const API_URL = import.meta.env.VITE_API_URL || 'https://usl72lj2m5.execute-api.us-east-2.amazonaws.com';

interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  status: 'Ativo' | 'Inativo' | 'Pendente' | 'ACTIVE' | 'INACTIVE';
  joinedAt: string;
  phone?: string;
  birth_date?: string;
  address?: string;
  address_street?: string;
  address_number?: string;
  address_complement?: string;
  address_neighborhood?: string;
  address_city?: string;
  address_state?: string;
  address_zip?: string;
  baptismDate?: string;
  memberSince?: string;
  cellGroup?: string;
  campus_id?: string;
  campus_ids?: string[];
  campusName?: string;
  cpf?: string;
  operational_permissions?: string[] | string;
}

interface MembersProps {
  selectedCampusId?: string;
  selectedOrganization?: any;
  userRole?: string;
}

export default function Members({ selectedCampusId = 'all', selectedOrganization, userRole = 'MEMBER' }: MembersProps) {
  const assignableRoles = CANONICAL_ROLES.filter(role => canAssignRole(userRole, role));
  const canConfigurePermissions = ['SUPERADMIN', 'PASTOR', 'ADMIN'].includes(normalizeRole(userRole));
  const [searchTerm, setSearchTerm] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [filterRole, setFilterRole] = useState('Todos');
  const [isLoading, setIsLoading] = useState(false);

  // Multi-state configuration
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);
  const [timelineMember, setTimelineMember] = useState<{ id: string; name: string } | null>(null);
  
  // Invite State
  const [isInviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({ 
    name: '', 
    email: '', 
    phone: '',
    birth_date: '',
    role: 'MEMBER',
    cellGroupId: '', 
    campusIds: ['campus_sede'] as string[],
    address_zip: '',
    address_street: '',
    address_number: '',
    address_complement: '',
    address_neighborhood: '',
    address_city: '',
    address_state: '',
    operational_permissions: [] as string[]
  });
  const [isInviting, setIsInviting] = useState(false);
  const [loadingCepInvite, setLoadingCepInvite] = useState(false);
  const [cellGroups, setCellGroups] = useState<{id: string, name: string}[]>([]);
  const [campusesList, setCampusesList] = useState<{id: string, name: string, is_headquarters?: number}[]>([]);
  
  // Edit State
  const [isEditModalOpen, setEditModalOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [editCampusIds, setEditCampusIds] = useState<string[]>([]);
  const [editOperationalPermissions, setEditOperationalPermissions] = useState<string[]>([]);
  const [loadingCepEdit, setLoadingCepEdit] = useState(false);
  const [editAddress, setEditAddress] = useState({
    birth_date: '',
    phone: '',
    cpf: '',
    address_zip: '',
    address_street: '',
    address_number: '',
    address_complement: '',
    address_neighborhood: '',
    address_city: '',
    address_state: ''
  });

  // Batch Import State
  const [isImportModalOpen, setImportModalOpen] = useState(false);
  const [importStep, setImportStep] = useState<'upload' | 'preview' | 'result'>('upload');
  const [importFileName, setImportFileName] = useState('');
  const { isFeatureEnabled } = useFeatureFlags();
  const invitationsAvailable = isFeatureEnabled('system.saas_member_import_invitations', false);
  const [sendInvitations, setSendInvitations] = useState(true);
  const [resendPending, setResendPending] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importCampusId, setImportCampusId] = useState(selectedCampusId !== 'all' ? selectedCampusId : 'campus_sede');
  const [parsedMembers, setParsedMembers] = useState<any[]>([]);
  const [isProcessingImport, setIsProcessingImport] = useState(false);
  const [importResult, setImportResult] = useState<{ total: number; created: number; updated: number; errors: any[]; invitation_errors: any[]; invitations_requested: number; invitations_skipped: number;tracking_pending:number } | null>(null);

  const handleDownloadTemplate = () => {
    const headers = [
      'Nome',
      'E-mail',
      'Telefone',
      'Data de Nascimento',
      'Cargo',
      'Célula',
      'Igreja',
      'Unidade',
      'CEP',
      'Rua',
      'Número',
      'Complemento',
      'Bairro',
      'Cidade',
      'UF'
    ];

    const sampleRows = [
      [
        'Lucas Silva Oliveira',
        'lucas.silva@exemplo.com',
        '(11) 98765-4321',
        '15/04/1992',
        'Membro',
        '',
        selectedOrganization?.name || '',
        campusesList.find(c => c.id === importCampusId)?.name || campusesList[0]?.name || '',
        '01310-100',
        'Avenida Paulista',
        '1000',
        'Apto 42',
        'Bela Vista',
        'São Paulo',
        'SP'
      ],
      [
        'Mariana Costa Santos',
        'mariana.costa@exemplo.com',
        '(21) 99888-7766',
        '28/09/1988',
        'Líder de Célula',
        '',
        selectedOrganization?.name || '',
        campusesList.find(c => c.id === importCampusId)?.name || campusesList[0]?.name || '',
        '22041-001',
        'Avenida Atlântica',
        '500',
        'Bloco B',
        'Copacabana',
        'Rio de Janeiro',
        'RJ'
      ]
    ];

    const csvRows = [
      headers.join(';'),
      ...sampleRows.map(row => row.map(cell => `"${(cell || '').replace(/"/g, '""')}"`).join(';'))
    ];

    // UTF-8 BOM (\uFEFF) para garantir abertura sem erros de acentuação no Excel
    const csvContent = '\uFEFF' + csvRows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const orgSlug = selectedOrganization?.name ? selectedOrganization.name.toLowerCase().replace(/\s+/g, '_') : 'igreja';
    link.setAttribute('download', `modelo_importacao_membros_${orgSlug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const parseCSVLine = (text: string, delimiter: string): string[] => {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        if (inQuotes && text[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current.trim());
    return values;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) {
          alert("Arquivo vazio.");
          return;
        }

        const lines = text.split(/\r?\n/).filter(line => line.trim().length > 0);
        if (lines.length < 2) {
          alert("A planilha deve conter pelo menos o cabeçalho e uma linha com membro.");
          return;
        }

        const firstLine = lines[0];
        const delimiter = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ';' : ',';

        const rawHeaders = parseCSVLine(lines[0], delimiter).map(h => 
          h.toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]/g, "")
        );

        const findIdx = (terms: string[]) => rawHeaders.findIndex(h => terms.some(t => h.includes(t)));
        const nameIdx = rawHeaders.findIndex(h => ['nome', 'nomecompleto', 'name', 'fullname'].includes(h));
        const campusIdx = findIdx(['unidade', 'filial', 'campus', 'congregacao']);
        const orgIdx = rawHeaders.findIndex(h => ['igreja', 'organizacao', 'rede'].includes(h));
        const emailIdx = findIdx(['email', 'mail']);
        const phoneIdx = findIdx(['telefone', 'phone', 'celular', 'whatsapp', 'fone']);
        const birthIdx = findIdx(['nascimento', 'birth', 'aniversario']);
        const roleIdx = findIdx(['cargo', 'funcao', 'role']);
        const cellIdx = findIdx(['celula', 'cell', 'grupo']);
        const zipIdx = findIdx(['cep', 'zip']);
        const streetIdx = findIdx(['rua', 'logradouro', 'endereco', 'street']);
        const numberIdx = findIdx(['numero', 'number', 'num']);
        const compIdx = findIdx(['complemento', 'complement']);
        const neighIdx = findIdx(['bairro', 'neighborhood']);
        const cityIdx = findIdx(['cidade', 'city']);
        const stateIdx = findIdx(['uf', 'estado', 'state']);

        const existingEmails = new Set(members.map(m => (m.email || '').toLowerCase().trim()));
        const parsed: any[] = [];
        const csvEmails = new Set<string>();
        const normalize = (value: string) => value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

        for (let i = 1; i < lines.length; i++) {
          const row = parseCSVLine(lines[i], delimiter);
          if (row.length === 0 || row.every(c => !c)) continue;

          const name = nameIdx !== -1 && row[nameIdx] ? row[nameIdx] : '';
          const email = emailIdx !== -1 && row[emailIdx] ? row[emailIdx].toLowerCase().trim() : '';
          const phone = phoneIdx !== -1 && row[phoneIdx] ? row[phoneIdx] : '';
          const birth_date = birthIdx !== -1 && row[birthIdx] ? row[birthIdx] : '';
          const role = roleIdx !== -1 && row[roleIdx] ? row[roleIdx] : '';
          const campus_name = campusIdx !== -1 ? row[campusIdx] || '' : '';
          const organization_name = orgIdx !== -1 ? row[orgIdx] || '' : '';
          const campusMatches = campus_name ? campusesList.filter(c => c.id === campus_name || normalize(c.name) === normalize(campus_name)) : [];
          const scopeError = organization_name && ![selectedOrganization?.id, selectedOrganization?.name, selectedOrganization?.slug].some(value => value && normalize(value) === normalize(organization_name))
            ? 'Igreja diferente do ambiente aberto' : campus_name && campusMatches.length !== 1 ? 'Unidade inexistente ou ambígua nesta igreja' : '';
          const cell_name = cellIdx !== -1 && row[cellIdx] ? row[cellIdx] : '';
          const address_zip = zipIdx !== -1 && row[zipIdx] ? row[zipIdx] : '';
          const address_street = streetIdx !== -1 && row[streetIdx] ? row[streetIdx] : '';
          const address_number = numberIdx !== -1 && row[numberIdx] ? row[numberIdx] : '';
          const address_complement = compIdx !== -1 && row[compIdx] ? row[compIdx] : '';
          const address_neighborhood = neighIdx !== -1 && row[neighIdx] ? row[neighIdx] : '';
          const address_city = cityIdx !== -1 && row[cityIdx] ? row[cityIdx] : '';
          const address_state = stateIdx !== -1 && row[stateIdx] ? row[stateIdx] : '';

          const isValidEmail = email && email.includes('@') && email.includes('.');
          const isValidName = name && name.trim().length >= 2;
          const isDuplicate = isValidEmail ? existingEmails.has(email) : false;

          const repeated = csvEmails.has(email); csvEmails.add(email);
          parsed.push({
            id: `row_${i}`,
            name,
            email,
            phone,
            birth_date,
            role,
            cell_name,
            campus_name, organization_name,
            address_zip,
            address_street,
            address_number,
            address_complement,
            address_neighborhood,
            address_city,
            address_state,
            isValid: Boolean(isValidEmail && isValidName && !scopeError && !repeated),
            isDuplicate,
            validationMessage: scopeError || (repeated ? 'E-mail repetido na planilha' : !isValidName
              ? 'Nome inválido ou ausente' 
              : !isValidEmail 
              ? 'E-mail inválido ou ausente' 
              : isDuplicate 
              ? 'Já cadastrado (será atualizado)' 
              : 'Pronto para cadastro')
          });
        }

        setParsedMembers(parsed);
        setImportStep('preview');
      } catch (err: any) {
        console.error("Erro ao processar planilha:", err);
        alert("Não foi possível ler o arquivo. Certifique-se de que é um CSV válido.");
      }
    };
    reader.readAsText(file);
  };

  const handleExecuteBatchImport = async () => {
    const validMembers = parsedMembers.filter(m => m.isValid);
    if (validMembers.length === 0) {
      alert("Nenhum membro válido para importar.");
      return;
    }

    if (!selectedOrganization?.id || !campusesList.some(c => c.id === importCampusId)) { alert('Selecione uma unidade válida desta igreja.'); return; }
    setIsProcessingImport(true);
    try {
      const headers = await getAuthHeaders();
      const totals = { total: validMembers.length, created: 0, updated: 0, errors: [] as any[], invitation_errors: [] as any[], invitations_requested: 0, invitations_skipped: 0,tracking_pending:0 };
      for (let offset = 0; offset < validMembers.length; offset += 10) {
        const batch = validMembers.slice(offset, offset + 10);
        setImportProgress(`Processando ${offset + 1}–${offset + batch.length} de ${validMembers.length}`);
        try {
          const res = await fetch(`${API_URL}/members/batch-import`, { method: 'POST', headers, body: JSON.stringify({
            members: batch, organization_id: selectedOrganization?.id, campus_id: importCampusId,
            send_invitations: invitationsAvailable && sendInvitations,
            resend_pending_invitations: invitationsAvailable && sendInvitations && resendPending
          }) });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Não foi possível processar este lote.');
          for (const key of ['created', 'updated', 'invitations_requested', 'invitations_skipped','tracking_pending'] as const) totals[key] += Number(data[key] || 0);
          totals.errors.push(...(data.errors || [])); totals.invitation_errors.push(...(data.invitation_errors || []));
        } catch (error) {
          totals.errors.push(...batch.map(member => ({name:member.name,email:member.email,error:(error as Error).message + ' Confira o cadastro antes de repetir; a confirmação pode ter sido perdida.'})));
          const remaining = validMembers.slice(offset + batch.length);
          totals.errors.push(...remaining.map(member => ({name:member.name,email:member.email,error:'Não processado após interrupção do lote anterior.'})));
          break;
        }
      }
      setImportResult(totals); setImportStep('result'); fetchMembers();
    } catch (err: any) {
      console.error(err);
      alert("Erro de conexão ao enviar planilha para o servidor.");
    } finally {
      setIsProcessingImport(false);
    }
  };

  const handleCepLookup = async (rawCep: string, target: 'invite' | 'edit') => {
    const cleanCep = rawCep.replace(/\D/g, '');
    if (cleanCep.length === 8) {
      if (target === 'invite') setLoadingCepInvite(true);
      else setLoadingCepEdit(true);
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
        if (res.ok) {
          const data = await res.json();
          if (!data.erro) {
            if (target === 'invite') {
              setInviteForm(prev => ({
                ...prev,
                address_street: data.logradouro || prev.address_street,
                address_neighborhood: data.bairro || prev.address_neighborhood,
                address_city: data.localidade || prev.address_city,
                address_state: data.uf || prev.address_state
              }));
            } else {
              setEditAddress(prev => ({
                ...prev,
                address_street: data.logradouro || prev.address_street,
                address_neighborhood: data.bairro || prev.address_neighborhood,
                address_city: data.localidade || prev.address_city,
                address_state: data.uf || prev.address_state
              }));
            }
          }
        }
      } catch (e) {
        console.warn('Erro ao consultar ViaCEP:', e);
      } finally {
        if (target === 'invite') setLoadingCepInvite(false);
        else setLoadingCepEdit(false);
      }
    }
  };

  useEffect(() => {
    fetchMembers();
    fetchCellGroups();
    fetchCampuses();
  }, [selectedCampusId, selectedOrganization]);

  const fetchCampuses = async () => {
    try {
      const headers = await getAuthHeaders();
      const orgId = selectedOrganization?.id || 'org_default';
      const response = await fetch(`${API_URL}/campuses?organization_id=${orgId}`, { headers });
      if (response.ok) {
        const json = await response.json();
        setCampusesList(json.data || []);
      }
    } catch (e) {}
  };

  const fetchCellGroups = async () => {
    try {
      const headers = await getAuthHeaders();
      const orgId = selectedOrganization?.id || 'org_default';
      const campusParam = selectedCampusId !== 'all' ? `&campus_id=${selectedCampusId}` : '';
      const response = await fetch(`${API_URL}/cell-groups?organization_id=${orgId}${campusParam}`, { headers });
      if (response.ok) {
        const json = await response.json();
        setCellGroups(json);
      }
    } catch (e) {
      console.error("Erro ao puxar células:", e);
    }
  };
  
  const fetchMembers = async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const orgId = selectedOrganization?.id || 'org_default';
      const campusParam = selectedCampusId !== 'all' ? `&campus_id=${selectedCampusId}` : '';
      const response = await fetch(`${API_URL}/members?organization_id=${orgId}${campusParam}`, { headers });
      if (response.ok) {
        const json = await response.json();
        setMembers((json.data || []).map((m: any) => ({
          ...m,
          joinedAt: m.created_at,
          birth_date: m.birth_date ? m.birth_date.split('T')[0] : '',
          address: m.address,
          address_street: m.address_street,
          address_number: m.address_number,
          address_complement: m.address_complement,
          address_neighborhood: m.address_neighborhood,
          address_city: m.address_city,
          address_state: m.address_state,
          address_zip: m.address_zip,
          baptismDate: m.baptism_date,
          cellGroup: m.cell_group_id,
          campus_ids: Array.isArray(m.campus_ids) ? m.campus_ids : (m.campus_ids ? JSON.parse(m.campus_ids) : [m.campus_id || 'campus_sede']),
          campusName: m.campus_name
        })));
      }
    } catch (e) {
      console.error("Erro ao puxar membros:", e);
    }
    setIsLoading(false);
  };

  // Close dropdown if clicking outside
  useEffect(() => {
    const handleClickOutside = () => setActiveDropdownId(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const toggleDropdown = (e: React.MouseEvent, memberId: string) => {
    e.stopPropagation();
    setActiveDropdownId(prev => prev === memberId ? null : memberId);
  };

  const handleEditClick = (member: Member) => {
    setMemberToEdit(member);
    setEditAddress({
      birth_date: member.birth_date ? member.birth_date.split('T')[0] : '',
      phone: member.phone || '',
      cpf: member.cpf || '',
      address_zip: member.address_zip || '',
      address_street: member.address_street || '',
      address_number: member.address_number || '',
      address_complement: member.address_complement || '',
      address_neighborhood: member.address_neighborhood || '',
      address_city: member.address_city || '',
      address_state: member.address_state || ''
    });
    const initialCampuses = member.campus_ids && member.campus_ids.length > 0 
      ? member.campus_ids 
      : (member.campus_id ? [member.campus_id] : ['campus_sede']);
    setEditCampusIds(initialCampuses);

    let initialPerms: string[] = [];
    if (Array.isArray(member.operational_permissions)) {
      initialPerms = member.operational_permissions;
    } else if (typeof member.operational_permissions === 'string') {
      try {
        initialPerms = JSON.parse(member.operational_permissions);
      } catch {
        initialPerms = [];
      }
    }
    setEditOperationalPermissions(initialPerms);

    setEditModalOpen(true);
    setActiveDropdownId(null);
  };

  const toggleInviteOperational = (permId: string) => {
    if (!canConfigurePermissions) return;
    setInviteForm(prev => {
      const currentPerms = prev.operational_permissions || [];
      const exists = currentPerms.includes(permId);
      return {
        ...prev,
        operational_permissions: exists 
          ? currentPerms.filter(p => p !== permId) 
          : [...currentPerms, permId]
      };
    });
  };

  const toggleEditOperational = (permId: string) => {
    if (!canConfigurePermissions) return;
    setEditOperationalPermissions(prev => {
      const current = prev || [];
      return current.includes(permId) ? current.filter(p => p !== permId) : [...current, permId];
    });
  };

  const toggleInviteCampus = (cId: string) => {
    const fallbackCampus = campusesList.some(c => c.id === selectedCampusId) ? selectedCampusId : campusesList[0]?.id || '';
    setInviteForm(prev => {
      const currentCampuses = prev.campusIds || [fallbackCampus];
      if (cId === 'all') {
        return { ...prev, campusIds: currentCampuses.includes('all') ? [fallbackCampus] : ['all'] };
      }
      let updated = currentCampuses.filter(id => id !== 'all');
      if (updated.includes(cId)) {
        updated = updated.filter(id => id !== cId);
        if (updated.length === 0) updated = [fallbackCampus];
      } else {
        updated.push(cId);
      }
      return { ...prev, campusIds: updated };
    });
  };

  const toggleEditCampus = (cId: string) => {
    setEditCampusIds(prev => {
      if (cId === 'all') {
        return prev.includes('all') ? ['campus_sede'] : ['all'];
      }
      let updated = prev.filter(id => id !== 'all');
      if (updated.includes(cId)) {
        updated = updated.filter(id => id !== cId);
        if (updated.length === 0) updated = ['campus_sede'];
      } else {
        updated.push(cId);
      }
      return updated;
    });
  };

  const handleStatusChange = async (member: Member, action: 'enable' | 'disable') => {
    try {
      const headers = await getAuthHeaders();
      const response = await fetch(`${API_URL}/members/status`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ email: member.email, action })
      });
      if (response.ok) {
        fetchMembers();
      } else {
        alert("Erro ao alterar o status na API.");
      }
    } catch(e) {
       console.error("Erro", e);
    }
  };

  const submitInvite = async () => {
    if (!inviteForm.name || !inviteForm.email || !inviteForm.phone) {
      return alert("Preencha todos os campos obrigatórios: Nome, E-mail e Telefone/WhatsApp.");
    }
    setIsInviting(true);
    try {
      const headers = await getAuthHeaders();
      const selectedCampuses = inviteForm.campusIds.includes('all')
        ? campusesList.map(campus => campus.id)
        : inviteForm.campusIds;
      if (!selectedCampuses.length) throw new Error('Selecione ao menos uma unidade cadastrada.');
      const fullInviteAddr = inviteForm.address_street
        ? `${inviteForm.address_street}, ${inviteForm.address_number || 'S/N'}${inviteForm.address_complement ? ` - ${inviteForm.address_complement}` : ''} - ${inviteForm.address_neighborhood}, ${inviteForm.address_city} - ${inviteForm.address_state}`
        : null;

      const payload = {
        name: inviteForm.name,
        email: inviteForm.email,
        phone: inviteForm.phone || null,
        birth_date: inviteForm.birth_date || null,
        role: normalizeRole(inviteForm.role),
        cellGroupId: inviteForm.cellGroupId || null,
        organization_id: selectedOrganization?.id || 'org_default',
        campus_id: selectedCampuses[0] || 'campus_sede',
        campus_ids: selectedCampuses,
        address: fullInviteAddr,
        address_zip: inviteForm.address_zip || null,
        address_street: inviteForm.address_street || null,
        address_number: inviteForm.address_number || null,
        address_complement: inviteForm.address_complement || null,
        address_neighborhood: inviteForm.address_neighborhood || null,
        address_city: inviteForm.address_city || null,
        address_state: inviteForm.address_state || null,
        ...(canConfigurePermissions ? { operational_permissions: inviteForm.operational_permissions } : {})
      };

      const resp = await fetch(`${API_URL}/members/invite`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      if (resp.ok) {
        const result=await resp.json();
        setInviteModalOpen(false);
        setInviteForm({ 
          name: '', 
          email: '', 
          phone: '',
          birth_date: '',
          role: 'MEMBER',
          cellGroupId: '', 
          campusIds: selectedCampusId !== 'all' ? [selectedCampusId] : ['campus_sede'],
          address_zip: '',
          address_street: '',
          address_number: '',
          address_complement: '',
          address_neighborhood: '',
          address_city: '',
          address_state: '',
          operational_permissions: []
        });
        alert("Convite solicitado! O membro foi cadastrado no sistema."+(result.activation_tracking_pending?' Parte do histórico de ativação ficou pendente; revise a medição antes de repetir o envio.':''));
        fetchMembers();
      } else {
        const err = await resp.json().catch(() => ({ error: 'Erro desconhecido ao processar convite' }));
        alert("Erro ao convidar: " + (err.error || err.message || 'Falha no processamento'));
      }
    } catch(e: any) {
      console.error("Erro no convite:", e);
      alert("Erro ao comunicar com a API: " + (e?.message || 'Verifique a conexão'));
    }
    setIsInviting(false);
  };

  const handleSendResetPassword = async (email: string) => {
     try {
       const headers = await getAuthHeaders();
       await fetch(`${API_URL}/members/reset-password`, {
         method: 'POST',
         headers,
         body: JSON.stringify({ email })
       });
       alert(`E-Mail de redefinição enviado para ${email}`);
     } catch(e) {}
  };

  const submitEditProfile = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!memberToEdit) return;
    const formData = new FormData(e.currentTarget);
    const selectedCampuses = editCampusIds.length > 0 ? editCampusIds : ['campus_sede'];
    const fullEditAddr = editAddress.address_street 
      ? `${editAddress.address_street}, ${editAddress.address_number || 'S/N'}${editAddress.address_complement ? ` - ${editAddress.address_complement}` : ''} - ${editAddress.address_neighborhood}, ${editAddress.address_city} - ${editAddress.address_state}`
      : (memberToEdit.address || null);

    const payload = {
      name: formData.get('name'),
      cpf: editAddress.cpf || formData.get('cpf') || null,
      baptismDate: formData.get('baptismDate') || null,
      ...(isCanonicalRole(normalizeRole(String(formData.get('role') || memberToEdit.role)))
        ? { role: normalizeRole(String(formData.get('role') || memberToEdit.role)) } : {}),
      cellGroupId: formData.get('cellGroupId') || null,
      campus_id: selectedCampuses.includes('all') ? memberToEdit.campus_id || campusesList[0]?.id : selectedCampuses[0],
      campus_ids: selectedCampuses,
      phone: editAddress.phone || formData.get('phone') || null,
      birth_date: editAddress.birth_date || null,
      address: fullEditAddr,
      address_zip: editAddress.address_zip || null,
      address_street: editAddress.address_street || null,
      address_number: editAddress.address_number || null,
      address_complement: editAddress.address_complement || null,
      address_neighborhood: editAddress.address_neighborhood || null,
      address_city: editAddress.address_city || null,
      address_state: editAddress.address_state || null,
      ...(canConfigurePermissions ? { operational_permissions: editOperationalPermissions } : {})
    };

    try {
       const headers = await getAuthHeaders();
       const resp = await fetch(`${API_URL}/members/${memberToEdit.id}`, {
         method: 'PUT',
         headers,
         body: JSON.stringify(payload)
       });
       if(resp.ok) {
          setEditModalOpen(false);
          fetchMembers();
       } else {
          alert('Erro na atualização');
       }
    } catch(e) { console.error(e) }
  };

  const getStatusBadge = (status: string) => {
    const s = status ? status.toUpperCase() : 'PENDENTE';
    if (s === 'ATIVO' || s === 'ACTIVE') {
        return (
        <span style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '6px', 
          background: '#ecfdf5', 
          color: '#047857', 
          padding: '3px 10px', 
          borderRadius: '9999px', 
          fontSize: '0.74rem', 
          fontWeight: 700, 
          border: '1px solid #a7f3d0' 
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
          Ativo
        </span>
      );
    }
    if (s === 'INATIVO' || s === 'INACTIVE') {
      return (
        <span style={{ 
          display: 'inline-flex', 
          alignItems: 'center', 
          gap: '6px', 
          background: '#fef2f2', 
          color: '#b91c1c', 
          padding: '3px 10px', 
          borderRadius: '9999px', 
          fontSize: '0.74rem', 
          fontWeight: 700, 
          border: '1px solid #fecaca' 
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#ef4444' }} />
          Inativo
        </span>
      );
    }
    return (
      <span style={{ 
        display: 'inline-flex', 
        alignItems: 'center', 
        gap: '6px', 
        background: '#fffbeb', 
        color: '#b45309', 
        padding: '3px 10px', 
        borderRadius: '9999px', 
        fontSize: '0.74rem', 
        fontWeight: 700, 
        border: '1px solid #fde68a' 
      }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b' }} />
        Pendente
      </span>
    );
  };

  const getRoleBadge = (role: string) => {
    const r = normalizeRole(role);
    const roleLabel = getRoleLabel(role);
    if (r === 'ADMIN' || r === 'SUPERADMIN') {
      return (
        <span style={{ background: '#ede9fe', color: '#6d28d9', border: '1px solid #ddd6fe', padding: '3px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>
          ⚡ {roleLabel}
        </span>
      );
    }
    if (r === 'LEADER') {
      return (
        <span style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '3px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>
          👥 {roleLabel}
        </span>
      );
    }
    if (r.includes('PASTOR')) {
      return (
        <span style={{ background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '3px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>
          🕊️ {roleLabel}
        </span>
      );
    }
    return (
      <span style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #e2e8f0', padding: '3px 10px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
        {roleLabel}
      </span>
    );
  };

  const importSettings = <div className="member-import-settings">
    <div><strong>Igreja do ambiente: {selectedOrganization?.name}</strong><p>A coluna Igreja é opcional e serve para conferência. Esta importação não muda de organização nem cria igrejas.</p></div>
    <label>Unidade padrão<select className="select-modern" disabled={isProcessingImport} value={importCampusId} onChange={event => setImportCampusId(event.target.value)}><option value="" disabled>Selecione uma unidade</option>{campusesList.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <p>Na coluna <strong>Unidade</strong>, informe o nome ou código de uma unidade já cadastrada. Em branco: novos membros usam a unidade padrão e os existentes mantêm o vínculo. Células devem existir nessa unidade; nomes repetidos exigem código.</p>
    <label className="member-import-option"><input type="checkbox" checked={invitationsAvailable && sendInvitations} disabled={!invitationsAvailable || isProcessingImport} onChange={event => setSendInvitations(event.target.checked)} /><span><strong>Enviar convite de primeiro acesso por e-mail</strong><small>Somente após salvar o cadastro. Cada novo usuário recebe uma senha temporária individual para definir sua senha pessoal.</small></span></label>
    {!invitationsAvailable && <p>Envio automático de convites indisponível neste ambiente.</p>}
    {invitationsAvailable && sendInvitations && <label className="member-import-option"><input type="checkbox" checked={resendPending} disabled={isProcessingImport} onChange={event => setResendPending(event.target.checked)} /><span><strong>Reenviar convites pendentes de cadastros existentes</strong><small>Apenas para quem ainda não definiu a primeira senha. Quem já ativou o acesso mantém sua senha.</small></span></label>}
  </div>;

  const filteredMembers = members.filter(m => {
    const matchesSearch = (m.name || '').toLowerCase().includes(searchTerm.toLowerCase()) || 
                          (m.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = filterRole === 'Todos' || normalizeRole(m.role) === filterRole;
    return matchesSearch && matchesRole;
  });

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '24px', width: '100%' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.3px' }}>
            Membros & Equipe Ministerial
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', margin: '4px 0 0 0' }}>
            Gestão de membresia, líderes, credenciais e alocação em congregações.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button 
            type="button"
            className="btn-secondary" 
            onClick={handleDownloadTemplate}
            title="Baixar planilha padrão (.csv) com colunas prontas para preenchimento"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', padding: '9px 14px' }}
          >
            <span>📥</span> Baixar Modelo (.csv)
          </button>
          
          <button 
            type="button"
            className="btn-secondary" 
            onClick={() => {
              setImportCampusId(campusesList.some(c => c.id === selectedCampusId) ? selectedCampusId : campusesList[0]?.id || '');
              setResendPending(false);
              setImportFileName('');
              setImportModalOpen(true);
              setImportStep('upload');
              setParsedMembers([]);
              setImportResult(null);
            }}
            title="Importar múltiplos membros via planilha CSV"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', padding: '9px 14px' }}
          >
            <span>📤</span> Importar Membros
          </button>

          <button 
            type="button"
            className="btn-primary" 
            onClick={() => {
              setInviteForm(prev => ({
                ...prev,
                campusIds: prev.campusIds.includes('all') ? ['all']
                  : prev.campusIds.some(id => campusesList.some(c => c.id === id))
                    ? prev.campusIds.filter(id => campusesList.some(c => c.id === id))
                    : [campusesList.some(c => c.id === selectedCampusId) ? selectedCampusId : campusesList[0]?.id || ''],
                operational_permissions: prev.operational_permissions || []
              }));
              setInviteModalOpen(true);
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          >
            <UserPlusIcon /> Convidar Membro / Líder
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ display: 'flex', gap: '12px', flex: 1, maxWidth: '640px' }}>
          <div className="search-pill" style={{ flex: 1 }}>
            <SearchIcon />
            <input 
              type="text" 
              placeholder="Buscar por nome ou e-mail..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <select 
            value={filterRole} 
            onChange={(e) => setFilterRole(e.target.value)}
            className="select-pill"
            style={{ padding: '8px 16px', fontSize: '0.84rem' }}
          >
            <option value="Todos">Todos os Cargos</option>
            {CANONICAL_ROLES.map(role => <option key={role} value={role}>{getRoleLabel(role)}</option>)}
          </select>
        </div>
        
        <div style={{ fontSize: '0.80rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          {filteredMembers.length} membro(s) encontrado(s)
        </div>
      </div>

      {/* Table Area */}
      <div style={{
        background: '#ffffff',
        borderRadius: 16,
        border: '1px solid var(--panel-border)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
        overflow: 'visible',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div style={{
          overflowX: 'auto',
          width: '100%',
          minHeight: filteredMembers.length <= 2 ? 360 : 'auto',
          paddingBottom: filteredMembers.length <= 2 ? 110 : 16
        }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: 960 }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid var(--panel-border)' }}>
                <th style={{ padding: '14px 20px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Membro
                </th>
                <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', width: 170 }}>
                  Cargo / Função
                </th>
                <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Unidades / Campi Autorizados
                </th>
                <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', width: 160 }}>
                  Célula
                </th>
                <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', width: 120 }}>
                  Status
                </th>
                <th style={{ padding: '14px 18px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', width: 120 }}>
                  Cadastro
                </th>
                <th style={{ padding: '14px 20px', fontSize: '0.76rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right', width: 170 }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                      <div className="spinner" style={{ width: 28, height: 28 }} />
                      <span>Carregando membros cadastrados...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: '2rem', marginBottom: 8 }}>👥</div>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-main)', marginBottom: 4 }}>
                      Nenhum membro encontrado nesta seleção
                    </div>
                    <div style={{ fontSize: '0.84rem' }}>
                      Tente alterar os termos de busca, limpar o filtro de cargo ou clique em "Convidar Membro" para cadastrar.
                    </div>
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                  const isAllCampuses = member.campus_ids?.includes('all');
                  return (
                    <tr 
                      key={member.id}
                      onClick={() => handleEditClick(member)}
                      style={{ 
                        borderBottom: '1px solid #f1f5f9', 
                        cursor: 'pointer',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      title="Clique sobre a linha para editar o membro"
                    >
                      <td style={{ padding: '16px 20px' }}>
                        <div className="user-cell">
                          <div className="member-avatar" style={{ background: 'var(--accent-primary-gradient)' }}>
                            {member.name ? member.name.charAt(0).toUpperCase() : 'M'}
                          </div>
                          <div>
                            <div className="member-meta-title" style={{ fontSize: '0.90rem', fontWeight: 700, color: 'var(--text-main)' }}>
                              {member.name}
                            </div>
                            <div className="member-meta-sub" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              {member.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        {getRoleBadge(member.role)}
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        {isAllCampuses ? (
                          <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 800 }}>
                            🌐 Todas as Unidades
                          </span>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {(member.campus_ids && member.campus_ids.length > 0 ? member.campus_ids : [member.campus_id]).map(cId => {
                              const foundCampus = campusesList.find(c => c.id === cId);
                              const campusName = foundCampus ? foundCampus.name : (cId === 'campus_sede' ? 'Sede' : 'Local');
                              return (
                                <span key={cId} style={{ background: '#f1f5f9', color: 'var(--text-main)', border: '1px solid var(--panel-border)', padding: '2px 7px', borderRadius: '6px', fontSize: '0.70rem', fontWeight: 700 }}>
                                  📍 {campusName}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                          {cellGroups.find(c => c.id === member.cellGroup)?.name ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <span>👥</span> {cellGroups.find(c => c.id === member.cellGroup)?.name}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Sem Célula</span>
                          )}
                        </span>
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        {getStatusBadge(member.status)}
                      </td>
                      <td style={{ padding: '16px 18px' }}>
                        <span style={{ fontSize: '0.80rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                          {member.joinedAt ? new Date(member.joinedAt).toLocaleDateString('pt-BR') : '-'}
                        </span>
                      </td>
                      <td style={{ padding: '16px 20px', textAlign: 'right', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                            onClick={() => handleEditClick(member)}
                            title="Editar Perfil & Unidades"
                          >
                            <EditIcon /> <span>Editar</span>
                          </button>

                          <button 
                            type="button"
                            className="action-circle-btn" 
                            style={{ width: 32, height: 32 }}
                            onClick={(e) => toggleDropdown(e, member.id)}
                            title="Mais opções"
                          >
                            <MoreVerticalIcon />
                          </button>
                        </div>

                        {activeDropdownId === member.id && (
                          <div style={{
                            position: 'absolute',
                            right: '20px',
                            top: '52px',
                            background: '#ffffff',
                            borderRadius: '12px',
                            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.16)',
                            border: '1px solid var(--panel-border)',
                            padding: '6px',
                            zIndex: 100,
                            minWidth: '200px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px'
                          }}>
                            <button 
                              type="button"
                              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', fontSize: '0.82rem', color: '#0f766e', textAlign: 'left', fontWeight: 700, background: '#f0fdfa', border: 'none', cursor: 'pointer' }}
                              onClick={() => {
                                setActiveDropdownId(null);
                                setTimelineMember({ id: member.id, name: member.name });
                              }}
                            >
                              🩺 Prontuário 360º Pastoral
                            </button>
                            <button 
                              type="button"
                              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--text-main)', textAlign: 'left', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}
                              onClick={() => handleEditClick(member)}
                            >
                              <EditIcon /> Editar Perfil & Unidades
                            </button>
                            <button 
                              type="button"
                              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'left', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}
                              onClick={() => handleSendResetPassword(member.email)}
                            >
                              🔑 Redefinir Senha
                            </button>
                            <div style={{ borderTop: '1px solid var(--panel-border)', margin: '4px 0' }}></div>
                            <button 
                              type="button"
                              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', fontSize: '0.82rem', color: '#dc2626', textAlign: 'left', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}
                              onClick={() => handleStatusChange(member, member.status === 'ACTIVE' || member.status === 'Ativo' ? 'disable' : 'enable')}
                            >
                              <BanIcon /> {member.status === 'ACTIVE' || member.status === 'Ativo' ? 'Inativar Acesso' : 'Reativar Acesso'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Summary Bar */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '14px 24px',
          background: '#f8fafc',
          borderTop: '1px solid var(--panel-border)',
          fontSize: '0.80rem',
          color: 'var(--text-muted)',
          fontWeight: 600,
          borderBottomLeftRadius: 16,
          borderBottomRightRadius: 16
        }}>
          <div>
            Total de <strong>{filteredMembers.length}</strong> membro(s) listado(s)
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>💡 <em>Clique em qualquer linha ou no botão "Editar" para atualizar dados cadastrais</em></span>
          </div>
        </div>
      </div>

      {/* ========================================================
          INVITE MODAL STUDIO (Com Múltipla Seleção de Unidades)
          ======================================================== */}
      {isInviteModalOpen && createPortal(
        <div className="modal-overlay animate-fade-in" onClick={() => setInviteModalOpen(false)}>
          <div className="modal-studio-container" style={{ maxWidth: 1140, maxHeight: '94vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-studio-header">
              <div className="modal-studio-header-left">
                <div className="modal-studio-header-icon">
                  <UserPlusIcon />
                </div>
                <div>
                  <h2 className="modal-studio-title">Convidar Membro ou Administrador</h2>
                  <p className="modal-studio-subtitle">
                    Cadastre o usuário e selecione uma ou mais unidades que ele terá acesso.
                  </p>
                </div>
              </div>
              <button className="modal-close-circle" onClick={() => setInviteModalOpen(false)}>✕</button>
            </div>

            <div className="modal-studio-body" style={{ padding: '24px 32px' }}>
              <div className="modal-studio-grid" style={{ gridTemplateColumns: '1.2fr 1fr', gap: 28 }}>
                {/* Left Column: Identificação & Contato */}
                <div className="modal-studio-column">
                  <div className="form-group-modern">
                    <label className="form-label-modern">Nome Completo *</label>
                    <input 
                      type="text" 
                      className="input-modern"
                      placeholder="Ex: Pr. João Victor" 
                      value={inviteForm.name} 
                      onChange={e => setInviteForm({...inviteForm, name: e.target.value})} 
                      required
                    />
                  </div>

                  <div className="form-group-modern">
                    <label className="form-label-modern">E-mail de Acesso *</label>
                    <input 
                      type="email" 
                      className="input-modern"
                      placeholder="joao@igreja.com" 
                      value={inviteForm.email} 
                      onChange={e => setInviteForm({...inviteForm, email: e.target.value})} 
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group-modern">
                      <label className="form-label-modern">Telefone / WhatsApp *</label>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="(00) 00000-0000" 
                        value={inviteForm.phone} 
                        onChange={e => setInviteForm({...inviteForm, phone: e.target.value})} 
                        required
                      />
                    </div>
                    <div className="form-group-modern">
                      <label className="form-label-modern">Data de Nascimento</label>
                      <input 
                        type="date" 
                        className="input-modern"
                        value={inviteForm.birth_date} 
                        onChange={e => setInviteForm({...inviteForm, birth_date: e.target.value})} 
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group-modern">
                      <label className="form-label-modern">Função / Cargo</label>
                      <select 
                        className="select-modern"
                        value={inviteForm.role} 
                        onChange={e => setInviteForm({...inviteForm, role: e.target.value})}
                      >
                        {assignableRoles.map(role => <option key={role} value={role}>{getRoleLabel(role)}</option>)}
                      </select>
                      <small>O perfil define as funções. O acesso de um pastor a uma ou várias unidades é definido abaixo.</small>
                    </div>

                    <div className="form-group-modern">
                      <label className="form-label-modern">Alocar em Célula</label>
                      <select 
                        className="select-modern"
                        value={inviteForm.cellGroupId} 
                        onChange={e => setInviteForm({...inviteForm, cellGroupId: e.target.value})}
                      >
                        <option value="">Não Alocar Inicialmente</option>
                        {cellGroups.map(c => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Endereço Residencial no Convite */}
                  <div style={{ marginTop: 8, padding: '10px 12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid var(--panel-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>📍 Endereço Residencial</span>
                      {loadingCepInvite && <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>Buscando CEP...</span>}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, marginBottom: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="CEP (00000-000)" 
                        value={inviteForm.address_zip} 
                        maxLength={9}
                        onChange={e => {
                          const val = e.target.value;
                          setInviteForm(prev => ({ ...prev, address_zip: val }));
                          if (val.replace(/\D/g, '').length === 8) {
                            handleCepLookup(val, 'invite');
                          }
                        }}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Logradouro / Rua" 
                        value={inviteForm.address_street} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_street: e.target.value }))}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8, marginBottom: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Nº" 
                        value={inviteForm.address_number} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_number: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Complemento" 
                        value={inviteForm.address_complement} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_complement: e.target.value }))}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 60px', gap: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Bairro" 
                        value={inviteForm.address_neighborhood} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_neighborhood: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Cidade" 
                        value={inviteForm.address_city} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_city: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="UF" 
                        maxLength={2}
                        style={{ textAlign: 'center' }}
                        value={inviteForm.address_state} 
                        onChange={e => setInviteForm(prev => ({ ...prev, address_state: e.target.value.toUpperCase() }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Seleção Múltipla de Unidades */}
                <div className="modal-studio-column">
                  <div className="form-group-modern">
                    <label className="form-label-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Unidades / Campi Autorizados *</span>
                      <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                        {(inviteForm.campusIds || []).includes('all') ? 'Todas as Unidades' : `${(inviteForm.campusIds || []).length} selecionada(s)`}
                      </span>
                    </label>
                    
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid var(--panel-border)',
                      borderRadius: '10px',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      maxHeight: '340px',
                      overflowY: 'auto'
                    }}>
                      {/* Opção Todas as Unidades */}
                      <div 
                        onClick={() => toggleInviteCampus('all')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          background: (inviteForm.campusIds || []).includes('all') ? 'var(--accent-primary-light)' : '#ffffff',
                          border: (inviteForm.campusIds || []).includes('all') ? '1px solid var(--accent-primary)' : '1px solid var(--panel-border)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '1rem' }}>🌐</span>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>Todas as Unidades</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Selecionar todas as unidades cadastradas neste convite</div>
                          </div>
                        </div>
                        <input 
                          type="checkbox" 
                          checked={(inviteForm.campusIds || []).includes('all')} 
                          onChange={() => {}} 
                          style={{ cursor: 'pointer' }}
                        />
                      </div>

                      {/* Lista de Campi Cadastrados */}
                      {campusesList.map(camp => {
                        const isChecked = (inviteForm.campusIds || []).includes('all') || (inviteForm.campusIds || []).includes(camp.id);
                        return (
                          <div 
                            key={camp.id}
                            onClick={() => toggleInviteCampus(camp.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: isChecked ? 'var(--accent-primary-light)' : '#ffffff',
                              border: isChecked ? '1px solid var(--accent-primary)' : '1px solid var(--panel-border)',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '1rem' }}>📍</span>
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                  {camp.name} {Boolean(camp.is_headquarters) ? '⭐ (Sede)' : ''}
                                </div>
                              </div>
                            </div>
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => {}} 
                              style={{ cursor: 'pointer' }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      Selecione uma ou mais congregações para liberar o acesso a este usuário.
                    </span>
                  </div>

                  {/* Permissões Operacionais e Administrativas */}
                  <div className="form-group-modern" style={{ marginTop: '16px' }}>
                    <label className="form-label-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>🛠️ Permissões Operacionais e Administrativas</span>
                      <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                        {(inviteForm.operational_permissions || []).length} habilitada(s)
                      </span>
                    </label>
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid var(--panel-border)',
                      borderRadius: '10px',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}>
                      {[
                        { id: 'kids_checkin', icon: '🚸', label: 'Check-in Kids', desc: 'Entrada de crianças nas salas e totem' },
                        { id: 'kids_checkout', icon: '🛡️', label: 'Checkout Kids', desc: 'Leitor QR/PIN e devolução aos pais' },
                        { id: 'events_checkin', icon: '🎟️', label: 'Portaria de Eventos', desc: 'Validação de ingressos na portaria' },
                        { id: 'kids_calls', icon: '📢', label: 'Chamador de Pais', desc: 'Notificar pais durante o culto' },
                        { id: 'secretariat.view', icon: '🗂️', label: 'Consultar Secretaria', desc: 'Visualização de painéis e prontuários eclesiásticos' },
                        { id: 'secretariat.manage_members', icon: '✍️', label: 'Editar Prontuários', desc: 'Cadastro e atualização de dados eclesiásticos' },
                        { id: 'secretariat.manage_transfers', icon: '🔁', label: 'Gerir Transferências', desc: 'Criar movimentações e transferências de membros' },
                        { id: 'secretariat.manage_baptisms', icon: '💧', label: 'Registrar Batismos', desc: 'Cadastrar dados e cerimônias de batismo' },
                        { id: 'secretariat.issue_documents', icon: '📄', label: 'Emitir Documentos', desc: 'Criar solicitações e emitir cartas ou certificados' },
                        { id: 'secretariat.manage_templates', icon: '📝', label: 'Gerir Modelos', desc: 'Criar modelos e cadastrar signatários' },
                        { id: 'secretariat.approve', icon: '✅', label: 'Aprovar Secretaria', desc: 'Aprovar transferências, solicitações e cancelamentos' }
                      ].map(perm => {
                        const isChecked = (inviteForm.operational_permissions || []).includes(perm.id);
                        return (
                          <div
                            key={perm.id}
                            onClick={() => toggleInviteOperational(perm.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: isChecked ? 'var(--accent-primary-light, #e6fffa)' : '#ffffff',
                              border: isChecked ? '1px solid var(--accent-primary, #0f766e)' : '1px solid var(--panel-border)',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '1rem' }}>{perm.icon}</span>
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                  {perm.label}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                  {perm.desc}
                                </div>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              style={{ cursor: 'pointer' }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      Define as ferramentas operacionais e administrativas liberadas para este usuário.
                    </span>
                    {((inviteForm.role || '').toUpperCase().includes('ADMIN') || (inviteForm.role || '').toUpperCase().includes('PASTOR')) && (
                      <div style={{
                        marginTop: '8px',
                        background: '#fffbeb',
                        border: '1px solid #fef3c7',
                        borderRadius: '8px',
                        padding: '6px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.72rem',
                        color: '#b45309',
                        fontWeight: 700
                      }}>
                        <span>👑</span> Administradores Master e Pastores possuem acesso completo a todas as ferramentas operacionais por padrão.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="modal-studio-footer">
              <button className="btn-secondary" onClick={() => setInviteModalOpen(false)}>Cancelar</button>
              <button className="btn-primary" onClick={submitInvite} disabled={isInviting}>
                <SendIcon /> {isInviting ? "Enviando..." : "Disparar Convite AWS"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================
          EDIT MODAL STUDIO (Com Múltipla Seleção de Unidades)
          ======================================================== */}
      {isEditModalOpen && memberToEdit && createPortal(
        <form className="modal-overlay animate-fade-in" onClick={() => setEditModalOpen(false)} onSubmit={submitEditProfile}>
          <div className="modal-studio-container" style={{ maxWidth: 1160, maxHeight: '94vh' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-studio-header">
              <div className="modal-studio-header-left">
                <div className="modal-studio-header-icon" style={{ background: 'var(--pastel-green-bg)', color: 'var(--pastel-green-text)' }}>
                  <EditIcon />
                </div>
                <div>
                  <h2 className="modal-studio-title">Editar Perfil & Unidades do Membro</h2>
                  <p className="modal-studio-subtitle">
                    Atualize os dados ministeriais, telefone e congregações vinculadas.
                  </p>
                </div>
              </div>
              <button type="button" className="modal-close-circle" onClick={() => setEditModalOpen(false)}>✕</button>
            </div>

            <div className="modal-studio-body" style={{ padding: '24px 32px' }}>
              <div className="modal-studio-grid" style={{ gridTemplateColumns: '1.2fr 1fr', gap: 28 }}>
                
                {/* Left Column: Dados Pessoais & Contato */}
                <div className="modal-studio-column">
                  <div className="form-group-modern">
                    <label className="form-label-modern">Nome Completo</label>
                    <input type="text" name="name" className="input-modern" defaultValue={memberToEdit.name} required />
                  </div>

                  <div className="form-group-modern">
                    <label className="form-label-modern">E-mail (Identificador)</label>
                    <input type="email" className="input-modern" defaultValue={memberToEdit.email} disabled style={{ opacity: 0.7 }} />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group-modern">
                      <label className="form-label-modern">Telefone / WhatsApp</label>
                      <input 
                        type="text" 
                        name="phone" 
                        className="input-modern" 
                        value={editAddress.phone} 
                        onChange={e => setEditAddress({ ...editAddress, phone: e.target.value })}
                        placeholder="(00) 00000-0000" 
                      />
                    </div>
                    <div className="form-group-modern">
                      <label className="form-label-modern">Data de Nascimento</label>
                      <input 
                        type="date" 
                        className="input-modern" 
                        value={editAddress.birth_date} 
                        onChange={e => setEditAddress({ ...editAddress, birth_date: e.target.value })}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="form-group-modern">
                      <label className="form-label-modern">CPF (Opcional)</label>
                      <input 
                        type="text" 
                        name="cpf" 
                        className="input-modern" 
                        value={editAddress.cpf} 
                        onChange={e => setEditAddress({ ...editAddress, cpf: e.target.value })}
                      />
                    </div>
                    <div className="form-group-modern">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <label className="form-label-modern" style={{ margin: 0 }}>Função / Cargo</label>
                        <button 
                          type="button"
                          style={{ color: 'var(--accent-primary)', fontSize: '0.74rem', fontWeight: 700 }}
                          onClick={() => handleSendResetPassword(memberToEdit.email)}
                        >
                          Redefinir Senha
                        </button>
                      </div>
                      <select name="role" className="select-modern" defaultValue={normalizeRole(memberToEdit.role)}>
                        {!assignableRoles.some(role => role === normalizeRole(memberToEdit.role)) && (
                          <option value={normalizeRole(memberToEdit.role)}>{getRoleLabel(memberToEdit.role)} (perfil atual)</option>
                        )}
                        {assignableRoles.map(role => <option key={role} value={role}>{getRoleLabel(role)}</option>)}
                      </select>
                      <small>O perfil não concede acesso a outras igrejas. Revise as unidades e permissões deste usuário.</small>
                    </div>
                  </div>

                  <div className="form-group-modern">
                    <label className="form-label-modern">Alocar em Célula</label>
                    <select name="cellGroupId" className="select-modern" defaultValue={memberToEdit.cellGroup || ''}>
                      <option value="">Nenhuma Célula</option>
                      {cellGroups.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Endereço Residencial Segregado na Edição */}
                  <div style={{ marginTop: 8, padding: '10px 12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid var(--panel-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-main)' }}>📍 Endereço Residencial</span>
                      {loadingCepEdit && <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>Buscando CEP...</span>}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 8, marginBottom: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="CEP (00000-000)" 
                        value={editAddress.address_zip} 
                        maxLength={9}
                        onChange={e => {
                          const val = e.target.value;
                          setEditAddress(prev => ({ ...prev, address_zip: val }));
                          if (val.replace(/\D/g, '').length === 8) {
                            handleCepLookup(val, 'edit');
                          }
                        }}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Logradouro / Rua" 
                        value={editAddress.address_street} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_street: e.target.value }))}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8, marginBottom: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Nº" 
                        value={editAddress.address_number} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_number: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Complemento" 
                        value={editAddress.address_complement} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_complement: e.target.value }))}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 60px', gap: 8 }}>
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Bairro" 
                        value={editAddress.address_neighborhood} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_neighborhood: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="Cidade" 
                        value={editAddress.address_city} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_city: e.target.value }))}
                      />
                      <input 
                        type="text" 
                        className="input-modern"
                        placeholder="UF" 
                        maxLength={2}
                        style={{ textAlign: 'center' }}
                        value={editAddress.address_state} 
                        onChange={e => setEditAddress(prev => ({ ...prev, address_state: e.target.value.toUpperCase() }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Vínculo de Célula & Múltiplas Unidades */}
                <div className="modal-studio-column">
                  <div className="form-group-modern">
                    <label className="form-label-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Unidades / Campi Autorizados</span>
                      <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                        {(editCampusIds || []).includes('all') ? 'Todas as Unidades' : `${(editCampusIds || []).length} selecionada(s)`}
                      </span>
                    </label>
                    
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid var(--panel-border)',
                      borderRadius: '10px',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      maxHeight: '360px',
                      overflowY: 'auto'
                    }}>
                      <div 
                        onClick={() => toggleEditCampus('all')}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          background: (editCampusIds || []).includes('all') ? 'var(--accent-primary-light)' : '#ffffff',
                          border: (editCampusIds || []).includes('all') ? '1px solid var(--accent-primary)' : '1px solid var(--panel-border)',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '1rem' }}>🌐</span>
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>Todas as Unidades</div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Acesso Global Multi-Campi</div>
                          </div>
                        </div>
                        <input 
                          type="checkbox" 
                          checked={editCampusIds.includes('all')} 
                          onChange={() => {}} 
                          style={{ cursor: 'pointer' }}
                        />
                      </div>

                      {campusesList.map(camp => {
                        const isChecked = editCampusIds.includes('all') || editCampusIds.includes(camp.id);
                        return (
                          <div 
                            key={camp.id}
                            onClick={() => toggleEditCampus(camp.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: isChecked ? 'var(--accent-primary-light)' : '#ffffff',
                              border: isChecked ? '1px solid var(--accent-primary)' : '1px solid var(--panel-border)',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '1rem' }}>📍</span>
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                  {camp.name} {Boolean(camp.is_headquarters) ? '⭐ (Sede)' : ''}
                                </div>
                              </div>
                            </div>
                            <input 
                              type="checkbox" 
                              checked={isChecked} 
                              onChange={() => {}} 
                              style={{ cursor: 'pointer' }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Permissões Operacionais e Administrativas */}
                  <div className="form-group-modern" style={{ marginTop: '16px' }}>
                    <label className="form-label-modern" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>🛠️ Permissões Operacionais e Administrativas</span>
                      <span style={{ fontSize: '0.70rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                        {(editOperationalPermissions || []).length} habilitada(s)
                      </span>
                    </label>
                    <div style={{
                      background: '#f8fafc',
                      border: '1px solid var(--panel-border)',
                      borderRadius: '10px',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}>
                      {[
                        { id: 'kids_checkin', icon: '🚸', label: 'Check-in Kids', desc: 'Entrada de crianças nas salas e totem' },
                        { id: 'kids_checkout', icon: '🛡️', label: 'Checkout Kids', desc: 'Leitor QR/PIN e devolução aos pais' },
                        { id: 'events_checkin', icon: '🎟️', label: 'Portaria de Eventos', desc: 'Validação de ingressos na portaria' },
                        { id: 'kids_calls', icon: '📢', label: 'Chamador de Pais', desc: 'Notificar pais durante o culto' },
                        { id: 'secretariat.view', icon: '🗂️', label: 'Consultar Secretaria', desc: 'Visualização de painéis e prontuários eclesiásticos' },
                        { id: 'secretariat.manage_members', icon: '✍️', label: 'Editar Prontuários', desc: 'Cadastro e atualização de dados eclesiásticos' },
                        { id: 'secretariat.manage_transfers', icon: '🔁', label: 'Gerir Transferências', desc: 'Criar movimentações e transferências de membros' },
                        { id: 'secretariat.manage_baptisms', icon: '💧', label: 'Registrar Batismos', desc: 'Cadastrar dados e cerimônias de batismo' },
                        { id: 'secretariat.issue_documents', icon: '📄', label: 'Emitir Documentos', desc: 'Criar solicitações e emitir cartas ou certificados' },
                        { id: 'secretariat.manage_templates', icon: '📝', label: 'Gerir Modelos', desc: 'Criar modelos e cadastrar signatários' },
                        { id: 'secretariat.approve', icon: '✅', label: 'Aprovar Secretaria', desc: 'Aprovar transferências, solicitações e cancelamentos' }
                      ].map(perm => {
                        const isChecked = (editOperationalPermissions || []).includes(perm.id);
                        return (
                          <div
                            key={perm.id}
                            onClick={() => toggleEditOperational(perm.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              background: isChecked ? 'var(--accent-primary-light, #e6fffa)' : '#ffffff',
                              border: isChecked ? '1px solid var(--accent-primary, #0f766e)' : '1px solid var(--panel-border)',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '1rem' }}>{perm.icon}</span>
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                  {perm.label}
                                </div>
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                                  {perm.desc}
                                </div>
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              style={{ cursor: 'pointer' }}
                            />
                          </div>
                        );
                      })}
                    </div>
                    <span style={{ fontSize: '0.70rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                      Define as ferramentas operacionais e administrativas liberadas para este usuário.
                    </span>
                    {((memberToEdit.role || '').toUpperCase().includes('ADMIN') || (memberToEdit.role || '').toUpperCase().includes('PASTOR')) && (
                      <div style={{
                        marginTop: '8px',
                        background: '#fffbeb',
                        border: '1px solid #fef3c7',
                        borderRadius: '8px',
                        padding: '6px 10px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.72rem',
                        color: '#b45309',
                        fontWeight: 700
                      }}>
                        <span>👑</span> Administradores Master e Pastores possuem acesso completo a todas as ferramentas operacionais por padrão.
                      </div>
                    )}
                  </div>
                </div>

              </div>
            </div>

            <div className="modal-studio-footer">
              <button type="button" className="btn-secondary" onClick={() => setEditModalOpen(false)}>Cancelar</button>
              <button type="submit" className="btn-primary">
                <CheckCircleIcon /> Salvar Alterações
              </button>
            </div>
          </div>
        </form>,
        document.body
      )}

      {/* ========================================================
          BATCH IMPORT MODAL STUDIO (Importação via Planilha CSV)
          ======================================================== */}
      {isImportModalOpen && createPortal(
        <div className="modal-overlay animate-fade-in" onClick={() => !isProcessingImport && setImportModalOpen(false)}>
          <div 
            className="modal-studio-container member-import-modal animate-scale-up"
            style={{ maxWidth: 1140, maxHeight: '94vh' }} 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="modal-studio-header">
              <div className="modal-studio-header-left">
                <div className="modal-studio-header-icon" style={{ background: 'rgba(15, 118, 110, 0.1)', color: 'var(--accent-primary, #0f766e)' }}>
                  📤
                </div>
                <div>
                  <h2 className="modal-studio-title">Importar Membros em Lote via Planilha</h2>
                  <p className="modal-studio-subtitle">
                    Confira os vínculos e envie os convites de primeiro acesso na mesma importação.
                  </p>
                </div>
              </div>
              {!isProcessingImport && (
                <button type="button" className="modal-close-circle" onClick={() => setImportModalOpen(false)}>✕</button>
              )}
            </div>

            {/* Body */}
            <div className="modal-studio-body" style={{ padding: '24px 32px' }}>
              
              {/* ETAPA 1: UPLOAD & CONFIGURAÇÃO */}
              {importStep === 'upload' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 780, margin: '0 auto' }}>
                  
                  {/* Dropzone Card */}
                  <div style={{
                    border: '2px dashed var(--accent-primary, #0f766e)',
                    borderRadius: 16,
                    padding: '40px 24px',
                    textAlign: 'center',
                    background: 'rgba(15, 118, 110, 0.02)',
                    cursor: 'pointer'
                  }}
                  onClick={() => document.getElementById('csv-file-input')?.click()}
                  >
                    <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>📁</div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 6px 0' }}>
                      Clique para selecionar sua planilha (.CSV)
                    </h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0 0 16px 0' }}>
                      Suporta arquivos separados por vírgula (,) ou ponto e vírgula (;) no formato UTF-8
                    </p>
                    <input 
                      id="csv-file-input" 
                      type="file" 
                      accept=".csv,text/csv,text/plain" 
                      onChange={handleFileUpload} 
                      style={{ display: 'none' }} 
                    />
                    <button type="button" className="btn-primary" style={{ pointerEvents: 'none' }}>
                      Escolher Arquivo do Computador
                    </button>
                  </div>

                  {importSettings}

                  {/* Template Info Card */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    background: 'rgba(15, 118, 110, 0.06)',
                    borderRadius: 12,
                    border: '1px solid rgba(15, 118, 110, 0.2)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: '1.2rem' }}>💡</span>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-main)' }}>
                        <strong>Ainda não tem a planilha preenchida?</strong> Baixe o modelo oficial com todas as colunas necessárias.
                      </div>
                    </div>
                    <button 
                      type="button" 
                      className="btn-secondary" 
                      onClick={handleDownloadTemplate}
                      style={{ fontSize: '0.80rem', padding: '6px 12px', whiteSpace: 'nowrap' }}
                    >
                      📥 Baixar Modelo Oficial (.csv)
                    </button>
                  </div>

                </div>
              )}

              {/* ETAPA 2: PREVIEW DOS DADOS */}
              {importStep === 'preview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  
                  {/* Resumo da Leitura */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-main)' }}>
                        Pré-visualização: {importFileName}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        Revise os registros identificados antes de gravar na base ministerial.
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.80rem', padding: '4px 10px', borderRadius: 20, background: '#f1f5f9', color: '#475569', fontWeight: 700 }}>
                        Total: {parsedMembers.length}
                      </span>
                      <span style={{ fontSize: '0.80rem', padding: '4px 10px', borderRadius: 20, background: 'rgba(16, 185, 129, 0.12)', color: '#059669', fontWeight: 700 }}>
                        ✓ {parsedMembers.filter(m => m.isValid && !m.isDuplicate).length} novos
                      </span>
                      {parsedMembers.some(m => m.isDuplicate) && (
                        <span style={{ fontSize: '0.80rem', padding: '4px 10px', borderRadius: 20, background: 'rgba(245, 158, 11, 0.12)', color: '#d97706', fontWeight: 700 }}>
                          ⚠ {parsedMembers.filter(m => m.isDuplicate).length} já cadastrados (atualização)
                        </span>
                      )}
                      {parsedMembers.some(m => !m.isValid) && (
                        <span style={{ fontSize: '0.80rem', padding: '4px 10px', borderRadius: 20, background: 'rgba(239, 68, 68, 0.12)', color: '#dc2626', fontWeight: 700 }}>
                          ✕ {parsedMembers.filter(m => !m.isValid).length} inválidos
                        </span>
                      )}
                    </div>
                  </div>

                  {importSettings}

                  {/* Tabela de Preview */}
                  <div style={{ 
                    maxHeight: '420px', 
                    overflowY: 'auto', 
                    border: '1px solid var(--panel-border)', 
                    borderRadius: 12,
                    background: '#ffffff'
                  }}>
                    <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', position: 'sticky', top: 0, zIndex: 10 }}>
                          <th style={{ padding: '10px 14px' }}>Status</th>
                          <th style={{ padding: '10px 14px' }}>Nome Completo</th>
                          <th style={{ padding: '10px 14px' }}>E-mail</th>
                          <th style={{ padding: '10px 14px' }}>Telefone</th>
                          <th style={{ padding: '10px 14px' }}>Nascimento</th>
                          <th style={{ padding: '10px 14px' }}>Cargo</th>
                          <th style={{ padding: '10px 14px' }}>Unidade</th><th style={{ padding: '10px 14px' }}>Célula</th>
                          <th style={{ padding: '10px 14px' }}>Endereço (Cidade/UF)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedMembers.map((m) => (
                          <tr key={m.id} style={{ borderBottom: '1px solid #f1f5f9', background: !m.isValid ? '#fef2f2' : m.isDuplicate ? '#fffbeb' : 'transparent' }}>
                            <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                              {!m.isValid ? (
                                <span title={m.validationMessage} style={{ fontSize: '0.72rem', background: '#fee2e2', color: '#b91c1c', padding: '2px 8px', borderRadius: 6, fontWeight: 700 }}>
                                  Inválido
                                  <small style={{ display: 'block', whiteSpace: 'normal', maxWidth: 180 }}>{m.validationMessage}</small>
                                </span>
                              ) : m.isDuplicate ? (
                                <span style={{ fontSize: '0.72rem', background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: 6, fontWeight: 700 }}>
                                  Atualização
                                </span>
                              ) : (
                                <span style={{ fontSize: '0.72rem', background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: 6, fontWeight: 700 }}>
                                  Novo
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--text-main)' }}>{m.name || '---'}</td>
                            <td style={{ padding: '10px 14px', color: 'var(--text-secondary)' }}>{m.email || '---'}</td>
                            <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{m.phone || '-'}</td>
                            <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{m.birth_date || '-'}</td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ fontSize: '0.72rem', background: '#f1f5f9', padding: '2px 7px', borderRadius: 4, fontWeight: 700 }}>
                                {m.role || (m.isDuplicate ? 'Manter cargo' : 'Membro')}
                              </span>
                            </td>
                            <td style={{ padding: '10px 14px' }}>{m.campus_name || (m.isDuplicate ? 'Manter cadastro' : campusesList.find(c => c.id === importCampusId)?.name)}</td>
                            <td style={{ padding: '10px 14px' }}>{m.cell_name || '-'}</td>
                            <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>
                              {m.address_city ? `${m.address_city}/${m.address_state || ''}` : m.address_street || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                </div>
              )}

              {/* ETAPA 3: RESULTADO FINAL */}
              {importStep === 'result' && importResult && (
                <div className="member-import-result" style={{ textAlign: 'center', padding: '32px 16px', maxWidth: 600, margin: '0 auto' }}>
                  <div style={{ fontSize: '3rem', marginBottom: 16 }}>🎉</div>
                  <h3 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', margin: '0 0 8px 0' }}>
                    Processamento Concluído!
                  </h3>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: 24 }}>
                    Confira os cadastros processados e a solicitação dos convites abaixo. Contas já ativadas mantêm sua senha.
                  </p>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 12,
                    marginBottom: 24
                  }}>
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 12, padding: '16px 12px' }}>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#15803d' }}>{importResult.created}</div>
                      <div style={{ fontSize: '0.78rem', color: '#166534', fontWeight: 700 }}>Novos Membros</div>
                    </div>
                    <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 12, padding: '16px 12px' }}>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#1d4ed8' }}>{importResult.updated}</div>
                      <div style={{ fontSize: '0.78rem', color: '#1e40af', fontWeight: 700 }}>Atualizados</div>
                    </div>
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 12px' }}>
                      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#64748b' }}>{importResult.errors?.length || 0}</div>
                      <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 700 }}>Falhas / Ignorados</div>
                    </div>
                  </div>

                  <div style={{
                    padding: 16,
                    background: 'rgba(15, 118, 110, 0.06)',
                    borderRadius: 12,
                    border: '1px solid rgba(15, 118, 110, 0.2)',
                    fontSize: '0.84rem',
                    color: 'var(--text-main)',
                    textAlign: 'left',
                    marginBottom: 20
                  }}>
                    <strong>{importResult.invitations_requested} convite(s) solicitado(s)</strong>
                    {importResult.tracking_pending>0&&<p role="status">Parte do histórico de ativação não foi registrada. Os cadastros e pedidos de convite foram processados; revise a medição antes de repetir a importação.</p>}
                    <p>O e-mail de primeiro acesso permite ao novo usuário entrar com senha temporária individual e definir sua senha pessoal. A confirmação de envio pelo provedor não garante a entrega na caixa de entrada.</p>
                    <p>{importResult.invitations_skipped} cadastro(s) sem novo convite. Usuários ativados não têm sua senha alterada.</p>
                    {(!sendInvitations || !invitationsAvailable) && <p>O envio automático estava desativado. Use “Redefinir Senha” para enviar os acessos depois.</p>}
                    {importResult.invitation_errors.length > 0 && <p>{importResult.invitation_errors.length} cadastro(s) salvo(s) com falha no convite. Reimporte somente essas linhas com “Reenviar convites pendentes” marcado.</p>}
                    {[...importResult.errors, ...importResult.invitation_errors].map((item, index) => <p key={index} style={{ color: '#b91c1c', marginTop: 8 }}>{item.name} · {item.email}: {item.error}</p>)}
                  </div>
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="modal-studio-footer">
              {importStep === 'upload' && (
                <>
                  <button type="button" className="btn-secondary" onClick={() => setImportModalOpen(false)}>
                    Cancelar
                  </button>
                  <button 
                    type="button" 
                    className="btn-primary" 
                    disabled={!importFileName}
                    onClick={() => setImportStep('preview')}
                  >
                    Avançar para Pré-visualização →
                  </button>
                </>
              )}

              {importStep === 'preview' && (
                <>
                  <button 
                    type="button" 
                    className="btn-secondary" 
                    disabled={isProcessingImport}
                    onClick={() => {
                      setImportStep('upload');
                      setParsedMembers([]);
                    }}
                  >
                    ← Trocar Arquivo
                  </button>
                  <button 
                    type="button" 
                    className="btn-primary" 
                    disabled={isProcessingImport || parsedMembers.filter(m => m.isValid).length === 0}
                    onClick={handleExecuteBatchImport}
                  >
                    {isProcessingImport ? importProgress || 'Processando Membros...' : `Confirmar Importação de ${parsedMembers.filter(m => m.isValid).length} Membros`}
                  </button>
                </>
              )}

              {importStep === 'result' && (
                <button 
                  type="button" 
                  className="btn-primary" 
                  onClick={() => setImportModalOpen(false)}
                >
                  Concluir e Fechar
                </button>
              )}
            </div>

          </div>
        </div>,
        document.body
      )}

      {/* MODAL PRONTUÁRIO 360º PASTORAL */}
      <MemberTimeline360Modal
        isOpen={!!timelineMember}
        memberId={timelineMember?.id || null}
        memberName={timelineMember?.name}
        onClose={() => setTimelineMember(null)}
      />
    </div>
  );
}
