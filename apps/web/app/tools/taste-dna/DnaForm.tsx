'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@1press/ui';
import { normalizeDomain } from '@1press/tools/domain';
import s from '../_components/tools.module.css';
import c from './dna.module.css';

/** Domain in, /dna/<domain> out. The DNA page itself belongs to the press lane. */
export function DnaForm() {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [going, setGoing] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const domain = normalizeDomain(value);
    if (!domain) {
      setError('Enter a public website, like stripe.com.');
      return;
    }
    setError(null);
    setGoing(true);
    router.push(`/dna/${domain}`);
  }

  return (
    <form className={c.form} onSubmit={submit} noValidate>
      <div className={s.field}>
        <label className={s.fieldLabel} htmlFor="dna-domain">
          Website
        </label>
        <div className={c.row}>
          <input
            id="dna-domain"
            name="domain"
            className={s.textInput}
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="stripe.com"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'dna-domain-error' : 'dna-domain-help'}
          />
          <Button type="submit" variant="primary" disabled={going}>
            {going ? 'Opening' : 'Read its taste'}
          </Button>
        </div>
        {error ? (
          <p id="dna-domain-error" className={c.error} role="alert">
            {error}
          </p>
        ) : (
          <p id="dna-domain-help" className={s.help}>
            A domain or any link to the site.
          </p>
        )}
      </div>
    </form>
  );
}
