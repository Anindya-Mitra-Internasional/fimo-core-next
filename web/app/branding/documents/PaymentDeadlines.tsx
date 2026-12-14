"use client";

import { useState } from "react";

export default function PaymentDeadlines() {
  const [scheme, setScheme] = useState("SEKALI");
  const installments = scheme === "TIGA_TAHAP";
  return (
    <fieldset className="staff-fields">
      <legend>Pembayaran</legend>
      <label htmlFor="n_skema">Skema pembayaran
        <select id="n_skema" name="skema" value={scheme} onChange={event => setScheme(event.target.value)}>
          <option value="SEKALI">1 kali</option>
          <option value="TIGA_TAHAP">3 tahap</option>
        </select>
      </label>
      <label hidden={installments} htmlFor="n_deadline">Batas pembayaran
        <input id="n_deadline" name="pay_deadline" type="date" disabled={installments} />
      </label>
      {[1, 2, 3].map(number => (
        <label key={number} hidden={!installments} htmlFor={`n_t${number}`}>Batas termin {number}
          <input id={`n_t${number}`} name={`termin_${number}`} placeholder="Contoh 7 Mei 2026" disabled={!installments} />
        </label>
      ))}
    </fieldset>
  );
}
