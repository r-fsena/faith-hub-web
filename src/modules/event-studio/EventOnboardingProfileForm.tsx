import type { FormEvent } from 'react';

export type EventOnboardingProfileFormValue = {
  name: string;
  email: string;
  mobile_phone: string;
  income_value: string;
  company_type: 'ASSOCIATION' | 'LIMITED' | 'INDIVIDUAL' | 'MEI';
  address: string;
  address_number: string;
  complement: string;
  province: string;
  postal_code: string;
  authorization_confirmed: boolean;
};

export const emptyOnboardingProfile = (): EventOnboardingProfileFormValue => ({
  name: '', email: '', mobile_phone: '', income_value: '', company_type: 'ASSOCIATION',
  address: '', address_number: '', complement: '', province: '', postal_code: '', authorization_confirmed: false,
});

export function onboardingProfilePayload(value: EventOnboardingProfileFormValue) {
  const money = value.income_value.trim();
  if (!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(money)) throw Error('Informe o faturamento mensal com até duas casas decimais.');
  const [whole, decimal = ''] = money.replace(',', '.').split('.');
  const income = Number(whole) * 100 + Number(decimal.padEnd(2, '0'));
  if (!Number.isSafeInteger(income) || income < 0) throw Error('Confira o faturamento mensal informado.');
  if (!value.authorization_confirmed) throw Error('Confirme a autorização para encaminhar o cadastro do titular.');
  return {
    name: value.name.trim(), email: value.email.trim(), mobile_phone: value.mobile_phone.replace(/\D/g, ''),
    income_value_cents: income, company_type: value.company_type, address: value.address.trim(),
    address_number: value.address_number.trim(), complement: value.complement.trim(),
    province: value.province.trim(), postal_code: value.postal_code.replace(/\D/g, ''),
  };
}

export default function EventOnboardingProfileForm({ value, disabled, replacing, onChange, onSubmit, onCancel }: {
  value: EventOnboardingProfileFormValue;
  disabled: boolean;
  replacing: boolean;
  onChange: (value: EventOnboardingProfileFormValue) => void;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
}) {
  const change = <K extends keyof EventOnboardingProfileFormValue>(field: K, next: EventOnboardingProfileFormValue[K]) => onChange({ ...value, [field]: next });
  return <form className="event-onboarding-profile" onSubmit={onSubmit} autoComplete="off">
    <fieldset disabled={disabled}>
      <legend>{replacing ? 'Atualizar dados de credenciamento' : 'Dados para credenciamento'}</legend>
      {replacing && <p className="event-finance-help">Informe os dados completos para substituir o perfil protegido. A situação da conta será novamente conferida antes de liberar vendas.</p>}
      <div className="event-finance-grid">
        <label className="event-finance-wide">Razão social<input required maxLength={160} value={value.name} onChange={event => change('name', event.target.value)} /></label>
        <label>Tipo de entidade<select value={value.company_type} onChange={event => change('company_type', event.target.value as EventOnboardingProfileFormValue['company_type'])}><option value="ASSOCIATION">Associação</option><option value="LIMITED">Sociedade limitada</option><option value="INDIVIDUAL">Empresário individual</option><option value="MEI">MEI</option></select></label>
        <label>E-mail do titular<input required type="email" maxLength={254} value={value.email} onChange={event => change('email', event.target.value)} /></label>
        <label>Celular com DDD<input required type="tel" inputMode="tel" maxLength={20} value={value.mobile_phone} onChange={event => change('mobile_phone', event.target.value)} /></label>
        <label>Faturamento mensal estimado (R$)<input required inputMode="decimal" maxLength={16} placeholder="Ex.: 10000,00" value={value.income_value} onChange={event => change('income_value', event.target.value)} /></label>
        <label>CEP<input required inputMode="numeric" maxLength={9} value={value.postal_code} onChange={event => change('postal_code', event.target.value.replace(/[^0-9-]/g, ''))} /></label>
        <label className="event-finance-wide">Endereço<input required maxLength={160} value={value.address} onChange={event => change('address', event.target.value)} /></label>
        <label>Número<input required maxLength={20} value={value.address_number} onChange={event => change('address_number', event.target.value)} /></label>
        <label>Complemento<input maxLength={80} value={value.complement} onChange={event => change('complement', event.target.value)} /></label>
        <label>Bairro<input required maxLength={100} value={value.province} onChange={event => change('province', event.target.value)} /></label>
      </div>
      <label className="event-finance-consent"><input required type="checkbox" checked={value.authorization_confirmed} onChange={event => change('authorization_confirmed', event.target.checked)} /><span>Confirmo que tenho autorização do titular para informar estes dados e encaminhá-los ao credenciamento.</span></label>
    </fieldset>
    <div className="event-finance-actions"><button type="button" className="btn-secondary" disabled={disabled} onClick={onCancel}>Cancelar</button><button type="submit" className="btn-primary" disabled={disabled}>{disabled ? 'Salvando…' : 'Salvar perfil de credenciamento'}</button></div>
  </form>;
}
