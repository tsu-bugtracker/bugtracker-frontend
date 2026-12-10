export interface PasswordStrength {
  score: number;
  label: string;
  barClassName: string;
  textClassName: string;
}

function getStrengthLabel(score: number): Omit<PasswordStrength, 'score'> {
  if (score <= 2) {
    return {
      label: 'Слабый',
      barClassName: 'bg-destructive',
      textClassName: 'text-destructive',
    };
  }

  if (score <= 4) {
    return {
      label: 'Средний',
      barClassName: 'bg-amber-500',
      textClassName: 'text-amber-600',
    };
  }

  return {
    label: 'Надёжный',
    barClassName: 'bg-emerald-500',
    textClassName: 'text-emerald-600',
  };
}

/**
 * Splits password quality into six visual segments for the reset form.
 */
export function getPasswordStrength(password: string): PasswordStrength {
  let score = 0;

  if (password.length >= 8) {
    score += 1;
  }
  if (password.length >= 12) {
    score += 1;
  }
  if (password.length >= 16) {
    score += 1;
  }
  if (/[a-zа-яё]/.test(password) && /[A-ZА-ЯЁ]/.test(password)) {
    score += 1;
  }
  if (/\d/.test(password)) {
    score += 1;
  }
  if (/[^A-Za-zА-Яа-яЁё0-9]/.test(password)) {
    score += 1;
  }

  return { score, ...getStrengthLabel(score) };
}
