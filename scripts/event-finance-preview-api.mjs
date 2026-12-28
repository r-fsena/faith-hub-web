/** Synthetic API state used only by the loopback preview and browser tests. */
export function createEventFinancePreviewApi({ records, reads, writes, consumeConflict }) {
  const onboardings = new Map(), profiles = new Map(), approvals = new Set(), bindings = new Map();
  let platformReady = true;
  const status = id => {
    const row = onboardings.get(id) || { recipient_id: id, revision: 0, state: 'NOT_PROVISIONED' };
    const record = records.get(id), approved = approvals.has(id), created = row.state === 'PROVISIONED';
    const submitted = record?.status === 'SUBMITTED', revisionMatches = profiles.get(id)?.registry_revision === record?.revision;
    return { ...row, profile_complete: profiles.has(id), registry_status: record?.status || 'DRAFT', platform_onboarding_ready: platformReady, can_provision: platformReady && profiles.has(id) && submitted && revisionMatches && row.state === 'NOT_PROVISIONED',
      account_status: created ? Object.fromEntries(['general', 'commercialInfo', 'documentation', 'bankAccountInfo'].map(key => [key, approved ? 'APPROVED' : 'PENDING'])) : null,
      documents: created && !approved ? [{ id: 'document-local', title: 'Documentação da entidade', status: 'PENDING', onboarding_url: 'https://onboarding.asaas.com/local-fixture-only', expires_at: '2099-01-01T00:00:00Z' }] : [],
      next_documents_check_at: null, charges_eligible: created && approved && submitted && revisionMatches, payouts_enabled: false,
    };
  };
  const bindingKey = (organization, campus, event) => JSON.stringify([organization, campus || null, event || null]);
  const bindingDto = (organization, campus, event) => {
    const own = bindings.get(bindingKey(organization, campus, event));
    const fromCampus = event && campus ? bindings.get(bindingKey(organization, campus, null)) : null;
    const fromOrganization = campus || event ? bindings.get(bindingKey(organization, null, null)) : null;
    const effective = own || fromCampus || fromOrganization;
    const recipient = effective ? records.get(effective.recipient_id) : null;
    return {
      data: { revision: own?.revision || 0, recipient_id: recipient?.id || null, recipient_name: recipient?.display_name || null,
        scope: event ? 'EVENT' : campus ? 'CAMPUS' : 'ORGANIZATION', campus_id: campus, event_id: event,
        inherited: !own && !!effective, source_scope: own ? (event ? 'EVENT' : campus ? 'CAMPUS' : 'ORGANIZATION') : fromCampus ? 'CAMPUS' : fromOrganization ? 'ORGANIZATION' : null,
        charges_eligible: recipient ? status(recipient.id).charges_eligible : false },
      recipients: [...records.values()].filter(row => row.organization_id === organization && (row.campus_id === null || row.campus_id === campus))
        .map(row => ({ id: row.id, display_name: row.display_name, campus_id: row.campus_id, charges_eligible: status(row.id).charges_eligible, provider_status: status(row.id).state })),
      environment: 'development',
    };
  };
  const send = (res, code, body) => { res.statusCode = code; res.end(JSON.stringify(body)); return true; };
  async function handle(req, res, context) {
    const { route, url, body, organization, referer } = context;
    const onboarding = route.match(/^\/event-recipients\/([^/]+)\/(onboarding|provision|sync)$/);
    if (!onboarding && route !== '/event-finance/bindings') return false;
    if (req.method === 'GET') reads.push({ route, organization });
    else writes.push({ route, method: req.method, organization, campus: req.headers['x-campus-id'], body });
    if (!['SUPERADMIN', 'PASTOR', 'ADMIN', 'TREASURER'].includes(referer.searchParams.get('role') || 'ADMIN')) return send(res, 403, { message: 'Perfil não autorizado.' });
    if (req.method !== 'GET' && consumeConflict()) return send(res, 409, { message: 'Conflito simulado.' });
    if (onboarding) {
      const record = records.get(onboarding[1]);
      if (!record || record.organization_id !== organization) return send(res, 404, { message: 'Cadastro não encontrado.' });
      if (req.method === 'GET' && onboarding[2] === 'onboarding') return send(res, 200, { data: status(record.id) });
      if (record.campus_id !== body.campus_id || body.organization_id !== organization) return send(res, 403, { message: 'Escopo inválido.' });
      const current = status(record.id);
      if (body.expected_revision !== current.revision) return send(res, 409, { message: 'Revisão alterada.' });
      if (onboarding[2] === 'onboarding' && req.method === 'PUT') {
        if (!body.authorization_confirmed || !body.profile?.name || !body.profile?.email) return send(res, 400, { message: 'Confira os dados de credenciamento.' });
        profiles.set(record.id, { profile: body.profile, registry_revision: record.revision }); onboardings.set(record.id, { recipient_id: record.id, revision: current.revision + 1, state: 'NOT_PROVISIONED' });
      } else if (onboarding[2] === 'provision' && req.method === 'POST') {
        if (!current.can_provision) return send(res, 409, { message: 'O cadastro atual deve estar enviado para revisão e completo.' });
        onboardings.set(record.id, { recipient_id: record.id, revision: current.revision + 1, state: referer.searchParams.get('provision') === 'uncertain' ? 'PROVISIONING_UNCERTAIN' : 'PROVISIONED' });
      } else if (onboarding[2] === 'sync' && req.method === 'POST' && current.state === 'PROVISIONED') {
        onboardings.set(record.id, { recipient_id: record.id, revision: current.revision + 1, state: current.state });
      } else return send(res, 405, { message: 'Operação indisponível.' });
      return send(res, 200, { data: status(record.id) });
    }
    const campus = req.method === 'GET' ? url.searchParams.get('campus_id') === 'all' ? null : url.searchParams.get('campus_id') : body.campus_id;
    const event = req.method === 'GET' ? url.searchParams.get('event_id') || null : body.event_id || null;
    if (!campus && referer.searchParams.get('role') !== 'SUPERADMIN' && referer.searchParams.get('organizationAccess') !== 'true') return send(res, 403, { message: 'Selecione uma unidade autorizada.' });
    if (req.method === 'GET') return send(res, 200, bindingDto(organization, campus, event));
    if (req.method !== 'PUT' || body.organization_id !== organization || !body.authorization_confirmed) return send(res, 400, { message: 'Confira a autorização.' });
    const key = bindingKey(organization, campus, event), current = bindings.get(key);
    if ((current?.revision || 0) !== body.expected_revision) return send(res, 409, { message: 'Vínculo atualizado.' });
    if (body.recipient_id === null) bindings.delete(key);
    else {
      const record = records.get(body.recipient_id);
      if (!record || record.organization_id !== organization || record.campus_id !== null && record.campus_id !== campus || !status(record.id).charges_eligible) return send(res, 400, { message: 'Selecione um recebedor apto deste escopo.' });
      bindings.set(key, { recipient_id: body.recipient_id, revision: (current?.revision || 0) + 1 });
    }
    return send(res, 200, bindingDto(organization, campus, event));
  }
  return { handle, controls: { approveRecipient(id) { approvals.add(id); }, setPlatformReady(ready) { platformReady = ready === true; }, getOnboarding: status, getBinding: bindingDto } };
}
