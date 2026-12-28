import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { checkPasswordRules } from '../services/profileHelpers';
import { useLanguage } from './LanguageContext';

interface PasswordRuleChecklistProps {
  password: string;
  testIdPrefix?: string;
}

export function PasswordRuleChecklist({
  password,
  testIdPrefix = 'pw-rule',
}: PasswordRuleChecklistProps) {
  const { t } = useLanguage();
  const rules = checkPasswordRules(password);
  const hasInput = password.length > 0;

  const items = [
    { key: 'length', ok: rules.minLength, label: t.pwRuleLength },
    { key: 'upper', ok: rules.hasUppercase, label: t.pwRuleUpper },
    { key: 'number', ok: rules.hasNumber, label: t.pwRuleNumber },
  ];

  return (
    <ul
      data-testid={`${testIdPrefix}-checklist`}
      className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold"
    >
      {items.map((item) => {
        const Icon = item.ok ? CheckCircle2 : Circle;
        const tone = item.ok
          ? 'text-[#4ade80]'
          : hasInput
            ? 'text-[#fca5a5]'
            : 'text-[#fde68a]/65';
        return (
          <li
            key={item.key}
            data-testid={`${testIdPrefix}-${item.key}`}
            data-satisfied={item.ok ? 'true' : 'false'}
            className={`inline-flex items-center gap-1 leading-tight transition-colors ${tone}`}
          >
            <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
