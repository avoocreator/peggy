import { useState } from 'react';
import { useData, setUi } from '../../store/store';
import { CATALOG, coinBalance, CatalogItem } from '../../store/rewards';
import { buyItem, equipAccessory, toggleShelfItem, updateSettings, setPetLock } from '../../store/actions';
import { PetSprite, usePetId, useSheet } from '../../widgets/pet/Pet';
import { THEME_BY_ID } from '../../themes/themes';
import { ACC_URLS, PET_META, SHEET_URLS } from '../../assets/manifest';
import { sfx } from '../../audio/engine';
import type { PetId } from '../../store/schema';

const TABS = [{ id: 'acc', label: 'aksesori pet' }, { id: 'shelf', label: 'dekor rak' }, { id: 'clip', label: 'klip & pin' }] as const;
const PETS: PetId[] = ['calico', 'owl', 'capy', 'axo', 'shiba', 'fox', 'origami', 'crtbot'];

export function Wardrobe() {
  const d = useData((x) => x);
  const coins = coinBalance(d);
  const petId = usePetId();
  const sheet = useSheet(petId, d.pet.equipped);
  const [tab, setTab] = useState<'acc' | 'shelf' | 'clip'>('acc');
  const themePet = THEME_BY_ID[d.settings.theme].pet;
  const items = CATALOG.filter((c) => c.kind === tab);
  const owned = (c: CatalogItem) => d.economy.unlocked.includes(c.id) || c.price === 0;
  const isOn = (c: CatalogItem) => c.kind === 'acc' ? d.pet.equipped[c.slot!] === c.id : c.kind === 'shelf' ? d.economy.shelf.includes(c.id) : d.settings.clipStyle === c.id.split(':')[1];
  const use = (c: CatalogItem) => {
    if (c.kind === 'acc') equipAccessory(c.slot!, isOn(c) ? null : c.id);
    else if (c.kind === 'shelf') toggleShelfItem(c.id);
    else { updateSettings({ clipStyle: isOn(c) ? 'tape' : c.id.split(':')[1] }); sfx('paper-stick'); }
  };
  return (
    <aside className="panel" role="dialog" aria-label="wardrobe">
      <button className="iconbtn" style={{ position: 'absolute', right: 14, top: 14 }} aria-label="tutup" onClick={() => { sfx('whoosh-close'); setUi({ panel: null }); }}><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
      <h2 className="display">wardrobe</h2>
      <div className="petprev"><div className="pet"><PetSprite key={petId} id={petId} anim="happy" sheet={sheet} /></div></div>
      <div style={{ textAlign: 'center', fontWeight: 700 }}>{PET_META[petId]?.name} <span className="coinchip" style={{ display: 'inline-flex', cursor: 'default', marginLeft: 6, height: 26 }}><i />{coins}</span></div>
      <section>
        <div className="row"><label>Kunci pet<small>pet tidak berganti saat tema berubah</small></label><button className={`switch ${d.pet.locked ? 'on' : ''}`} role="switch" aria-checked={d.pet.locked} aria-label="kunci pet" onClick={() => setPetLock(!d.pet.locked, d.pet.locked ? undefined : petId)} /></div>
        {d.pet.locked && <div className="chips">{PETS.map((p) => <button key={p} className={`chip ${d.pet.lockedId === p ? 'on' : ''}`} onClick={() => setPetLock(true, p)}>{PET_META[p]?.name}{p === themePet ? ' ★' : ''}</button>)}</div>}
      </section>
      <section>
        <div className="chips" style={{ marginBottom: 10 }}>{TABS.map((t) => <button key={t.id} className={`chip ${tab === t.id ? 'on' : ''}`} onClick={() => { setTab(t.id); sfx('tick'); }}>{t.label}</button>)}</div>
        {tab === 'shelf' && <small style={{ color: 'var(--text-soft)' }}>Maksimal 3 dekorasi di rak.</small>}
        <div className="grid-items" style={{ marginTop: 8 }}>
          {items.map((c) => {
            const ok = owned(c), on = isOn(c), can = coins >= c.price;
            return (
              <button key={c.id} className={`item ${on ? 'on' : ''} ${ok ? '' : 'locked'}`} onClick={() => (ok ? use(c) : buyItem(c.id))} disabled={!ok && !can} aria-label={`${c.name}${ok ? (on ? ' dipakai' : '') : ` terkunci, ${c.price} koin`}`}>
                <span className="prev" style={c.kind === 'acc' ? { backgroundImage: `url(${SHEET_URLS[petId]})`, backgroundSize: `${6 * 56}px ${7 * 56}px`, backgroundPosition: '0 0', backgroundRepeat: 'no-repeat' } : undefined}>{c.kind === 'acc' && ACC_URLS[`${petId}/${c.id.split(':')[1]}`] && <img src={ACC_URLS[`${petId}/${c.id.split(':')[1]}`]} alt="" />}{c.kind !== 'acc' && <span style={{ fontSize: 30, display: 'grid', placeItems: 'center', height: '100%' }}>{c.kind === 'shelf' ? '🪴' : '📎'}</span>}</span>
                <b>{c.name}</b>
                <span className="price">{ok ? (on ? '✓ dipakai' : 'pasang') : <><i style={{ width: 12, height: 12, borderRadius: '50%', background: '#f7c948', border: '2px solid var(--line)', display: 'inline-block' }} />{c.price}</>}</span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
