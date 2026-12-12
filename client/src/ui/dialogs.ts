// Reusable dialogs: practice setup, create room, password, daily check-in.
import { h, fmt, replace } from './dom';
import { icon } from './icons';
import { mapThumb, coin, gem, cur } from './artkit';
import { MAPS } from '../../../shared/catalog';
import type { GameMode } from '../../../shared/types';
import { openModal, toast, errToast, busy } from './overlay';
import { svc, CHECKIN_REWARDS, joinRoom, ApiError } from './services';
import type { RoomSummary } from '../../../shared/protocol';
import { store, setUser, todayVN } from './state';
import { go } from './router';
import { audio } from '../audio';
import { confetti } from './dom';

export function mapPicker(initial: string, onPick: (id: string) => void, disabled = false): HTMLElement {
  let sel = initial;
  const wrap = h('div', { class: 'map-pick', role: 'radiogroup', 'aria-label': 'Chọn bản đồ' });
  const cards: HTMLButtonElement[] = [];
  for (const m of MAPS) {
    const b = h('button', { type: 'button', class: 'map-card', role: 'radio', 'aria-checked': String(m.id === sel), disabled, 'data-theme': m.theme },
      h('div', { class: 'thumb' }, mapThumb(m.id, 150, 130)),
      h('div', { class: 'map-name' }, m.name), h('span', { class: 'map-check' }, icon('check', 16)));
    b.onclick = () => { sel = m.id; for (const c of cards) c.setAttribute('aria-checked', String(c === b)); onPick(m.id); };
    cards.push(b); wrap.appendChild(b);
  }
  return wrap;
}

export function segmented<T extends string>(opts: { v: T; label: any }[], initial: T, onPick: (v: T) => void, disabled = false): HTMLElement {
  const wrap = h('div', { class: 'tabs seg', role: 'radiogroup' });
  const bs: HTMLButtonElement[] = [];
  for (const o of opts) {
    const b = h('button', { type: 'button', class: 'tab', role: 'radio', 'aria-selected': String(o.v === initial), 'aria-checked': String(o.v === initial), disabled }, o.label);
    b.onclick = () => { for (const x of bs) { x.setAttribute('aria-selected', String(x === b)); x.setAttribute('aria-checked', String(x === b)); } onPick(o.v); };
    bs.push(b); wrap.appendChild(b);
  }
  return wrap;
}

export function stepper(min: number, max: number, initial: number, onChange: (n: number) => void): HTMLElement {
  let n = initial;
  const val = h('div', { class: 'step-val num' }, String(n));
  const set = (v: number) => { n = Math.max(min, Math.min(max, v)); val.textContent = String(n); minus.disabled = n <= min; plus.disabled = n >= max; onChange(n); };
  const minus = h('button', { type: 'button', class: 'btn icon sm', 'aria-label': 'Bớt', onclick: () => set(n - 1) }, icon('minus', 16));
  const plus = h('button', { type: 'button', class: 'btn icon sm', 'aria-label': 'Thêm', onclick: () => set(n + 1) }, icon('plus', 16));
  setTimeout(() => set(n));
  return h('div', { class: 'stepper' }, minus, val, plus);
}

export function practiceDialog(): void {
  let mapId = 'meadow', mode: GameMode = 'ffa', bots = 5;
  const botDots = h('div', { class: 'bot-dots' });
  const renderDots = () => { replace(botDots, Array.from({ length: 7 }, (_, i) => h('span', { class: i < bots ? 'on' : '' }, icon('robot', 18)))); };
  renderDots();
  openModal({
    title: [icon('robot', 26), ' Luyện tập với máy'], wide: true,
    body: h('div', { class: 'form-grid' },
      h('div', { class: 'fg-label' }, icon('map', 18), 'Bản đồ'), mapPicker(mapId, (v) => (mapId = v)),
      h('div', { class: 'fg-row' },
        h('div', { class: 'col grow' }, h('div', { class: 'fg-label' }, icon('flag', 18), 'Chế độ'),
          segmented<GameMode>([{ v: 'ffa', label: [icon('sword', 18), 'Đấu đơn'] }, { v: 'team', label: [icon('users', 18), 'Đồng đội'] }], mode, (v) => (mode = v))),
        h('div', { class: 'col' }, h('div', { class: 'fg-label' }, icon('robot', 18), 'Số máy'),
          h('div', { class: 'row' }, stepper(1, 7, bots, (n) => { bots = n; renderDots(); }), botDots))),
      h('div', { class: 'note' }, icon('info', 18), 'Chế độ luyện tập chạy ngay trên máy bạn, không cần mạng và không tính điểm xếp hạng.')),
    actions: [
      { label: 'Để sau', cls: 'ghost' },
      { label: [icon('play', 20), 'Bắt đầu'], cls: 'primary', autofocus: true, onClick: (c) => { c(); go('game', { kind: 'practice', mapId, mode, bots }); } },
    ],
  });
}

export function createRoomDialog(): void {
  const u = store.user;
  let mapId = 'meadow', mode: GameMode = 'ffa';
  const name = h('input', { class: 'input', maxlength: '28', value: u ? `Phòng của ${u.displayName}` : 'Phòng mới', 'aria-label': 'Tên phòng' }) as HTMLInputElement;
  const pw = h('input', { class: 'input', maxlength: '12', placeholder: 'Để trống nếu không khóa', 'aria-label': 'Mật khẩu phòng' }) as HTMLInputElement;
  openModal({
    title: [icon('plus', 26), ' Tạo phòng mới'], wide: true,
    body: h('div', { class: 'form-grid' },
      h('div', { class: 'fg-row' },
        h('div', { class: 'field grow' }, h('label', null, 'Tên phòng'), name),
        h('div', { class: 'field', style: 'width:210px' }, h('label', null, 'Mật khẩu (tùy chọn)'), h('div', { class: 'input-wrap' }, icon('lock', 18), pw))),
      h('div', { class: 'fg-label' }, icon('flag', 18), 'Chế độ'),
      segmented<GameMode>([{ v: 'ffa', label: [icon('sword', 18), 'Đấu đơn'] }, { v: 'team', label: [icon('users', 18), 'Đồng đội'] }], mode, (v) => (mode = v)),
      h('div', { class: 'fg-label' }, icon('map', 18), 'Bản đồ'), mapPicker(mapId, (v) => (mapId = v))),
    actions: [
      { label: 'Hủy', cls: 'ghost' },
      { label: [icon('check', 20), 'Tạo phòng'], cls: 'primary', onClick: async (c) => {
        const n = name.value.trim(); if (n.length < 2) { toast('Tên phòng cần ít nhất 2 ký tự.', 'warn'); return; }
        const id = await svc.createRoom({ name: n, mode, mapId, password: pw.value.trim() || undefined });
        c(); go('room', { roomId: id, password: pw.value.trim() || undefined });
      } },
    ],
  });
}

export function passwordDialog(roomName: string): Promise<string | null> {
  return new Promise((resolve) => {
    const pw = h('input', { class: 'input', maxlength: '12', placeholder: 'Mật khẩu phòng', type: 'password', 'aria-label': 'Mật khẩu phòng' }) as HTMLInputElement;
    let done = false;
    const m = openModal({
      title: [icon('lock', 24), ' Phòng có khóa'],
      body: h('div', { class: 'col' }, h('div', { style: 'font-weight:700' }, `Nhập mật khẩu để vào “${roomName}”.`), h('div', { class: 'input-wrap' }, icon('lock', 18), pw)),
      actions: [{ label: 'Hủy', cls: 'ghost' }, { label: 'Vào phòng', cls: 'primary', onClick: (c) => { done = true; resolve(pw.value); c(); } }],
      onClose: () => { if (!done) resolve(null); },
    });
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') { done = true; resolve(pw.value); m.close(); } });
  });
}

/** Join a room by its 4-digit code. Locked rooms ask for the password (known from the room list, or when the
 *  server rejects the connection with a password message). Connects first, then opens the room screen. */
export function joinCodeDialog(getRooms: () => RoomSummary[] = () => [], opts: { code?: string } = {}): void {
  let code = (opts.code ?? '').replace(/\D/g, '').slice(0, 4);
  let needPw = false;
  const boxes = Array.from({ length: 4 }, () => h('span', { class: 'code-box num' }));
  const input = h('input', { class: 'code-input', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', maxlength: '4', 'aria-label': 'Mã phòng gồm 4 chữ số', value: code }) as HTMLInputElement;
  const codeWrap = h('label', { class: 'code-wrap' }, input, h('span', { class: 'code-hash' }, '#'), boxes);
  const info = h('div', { class: 'code-info' });
  const err = h('div', { class: 'code-err', role: 'alert' });
  const pw = h('input', { class: 'input', type: 'password', maxlength: '16', placeholder: 'Mật khẩu phòng', 'aria-label': 'Mật khẩu phòng' }) as HTMLInputElement;
  const pwRow = h('div', { class: 'code-pw', hidden: true }, h('div', { class: 'fg-label' }, icon('lock', 18), 'Phòng có khóa — nhập mật khẩu'), h('div', { class: 'input-wrap' }, icon('lock', 18), pw));
  const known = () => (code.length === 4 ? getRooms().find((r) => r.id === code) : undefined);
  const showPw = (msg = '') => {
    needPw = true; pwRow.hidden = false; err.textContent = msg;
    setTimeout(() => { pw.focus(); pw.select(); }, 30);
  };
  const sync = () => {
    boxes.forEach((b, i) => { b.textContent = code[i] ?? ''; b.classList.toggle('on', i === Math.min(code.length, 3) && document.activeElement === input); b.classList.toggle('filled', i < code.length); });
    const r = known();
    replace(info, r
      ? h('div', { class: 'code-room' }, mapThumb(r.mapId, 52, 44),
        h('div', { class: 'col', style: 'gap:2px;min-width:0' }, h('b', { class: 'ellipsis' }, r.name),
          h('span', { class: 'muted tiny' }, `${MAPS.find((m) => m.id === r.mapId)?.name ?? r.mapId} · ${r.players}/${r.max} người`, r.status === 'playing' ? ' · đang chơi' : '')),
        r.locked ? icon('lock', 18, 'lock-ico') : null)
      : h('div', { class: 'muted tiny code-hint' }, code.length < 4 ? 'Mã phòng là 4 chữ số, ví dụ #1061 — xin mã từ chủ phòng nhé.' : 'Bấm Vào phòng để tìm phòng này.'));
    if (r?.locked && !needPw) showPw();
    joinBtn.disabled = code.length < 4;
  };
  input.addEventListener('input', () => {
    code = input.value.replace(/\D/g, '').slice(0, 4); input.value = code; err.textContent = '';
    if (needPw && !known()?.locked) { needPw = false; pwRow.hidden = true; pw.value = ''; }
    sync();
  });
  input.addEventListener('focus', sync); input.addEventListener('blur', sync);
  const submit = async () => {
    if (code.length < 4) { err.textContent = 'Mã phòng gồm đúng 4 chữ số.'; input.focus(); return; }
    const r = known();
    if (r?.locked && !needPw) { showPw(); return; }
    if (needPw && !pw.value) { err.textContent = 'Nhập mật khẩu phòng để vào.'; pw.focus(); return; }
    try {
      if (store.mode === 'mock') { // offline/demo: emulate the server's answers from the mock room list
        if (!r) throw new ApiError(`Không tìm thấy phòng #${code}. Kiểm tra lại mã nhé.`, 404);
        if (r.locked && store.demo && pw.value !== '1234') throw new ApiError('Sai mật khẩu phòng.', 403);
        if (r.players >= r.max) throw new ApiError('Phòng đã đầy.', 409);
      }
      const conn = await joinRoom(code, needPw ? pw.value : undefined);
      m.close(); go('room', { conn, roomId: code });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không vào được phòng.';
      audio.sfx('error');
      if (/mật khẩu/i.test(msg)) {
        if (!needPw) showPw('Phòng này có khóa. Nhập mật khẩu để vào.');
        else { err.textContent = 'Sai mật khẩu, thử lại nhé.'; pw.classList.add('invalid'); pw.focus(); pw.select(); }
      } else err.textContent = /không tồn tại|không tìm thấy/i.test(msg) ? `Không tìm thấy phòng #${code}. Kiểm tra lại mã nhé.` : msg;
    }
  };
  pw.addEventListener('input', () => { pw.classList.remove('invalid'); err.textContent = ''; });
  for (const x of [input, pw]) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinBtn.click(); } });
  const m = openModal({
    title: [icon('invite', 24), ' Vào phòng bằng mã'], cls: 'code-modal',
    body: h('div', { class: 'code-dlg' }, codeWrap, info, pwRow, err),
    actions: [{ label: 'Hủy', cls: 'ghost' }, { label: [icon('play', 20), 'Vào phòng'], cls: 'primary', id: 'code-join', onClick: submit }],
  });
  const joinBtn = m.el.querySelector('#code-join') as HTMLButtonElement;
  sync();
  setTimeout(() => { if (needPw) pw.focus(); else input.focus(); sync(); }, 80);
}

export function checkinDialog(onDone?: () => void): void {
  const u = store.user; if (!u) return;
  const today = todayVN();
  const doneToday = u.lastCheckin === today;
  const continuing = u.lastCheckin === todayVN(-1) || doneToday;
  const streak = continuing ? u.checkinStreak : 0;               // days already claimed in this cycle
  const claimedInCycle = doneToday ? ((streak - 1) % 7) + 1 : streak % 7;
  const todayIdx = doneToday ? claimedInCycle - 1 : claimedInCycle; // 0-based day index of "today"
  const grid = h('div', { class: 'cal' });
  const renderGrid = (claimedN: number, todayI: number, justClaimed = false) => {
    replace(grid, CHECKIN_REWARDS.map((r, i) => {
      const claimed = i < claimedN; const isToday = i === todayI;
      return h('div', { class: 'cal-day' + (claimed ? ' claimed' : '') + (isToday ? ' today' : '') + (i === 6 ? ' big' : '') + (justClaimed && isToday ? ' pop-in' : '') },
        h('div', { class: 'cal-head' }, `Ngày ${i + 1}`),
        h('div', { class: 'cal-reward' }, r.gems ? gem(i === 6 ? 40 : 30) : coin(30), i === 6 && r.coins ? coin(30) : null),
        h('div', { class: 'cal-amt num' }, [r.coins && !(i === 6) ? fmt(r.coins) : null, r.gems ? `${r.gems} KC` : null, i === 6 && r.coins ? `+${fmt(r.coins)} xu` : null].filter(Boolean).join(' ')),
        claimed ? h('div', { class: 'cal-stamp' }, icon('check', 26)) : null);
    }));
  };
  renderGrid(claimedInCycle, todayIdx);
  const streakEl = h('b', { class: 'num' }, `${streak} ngày`);
  const btn = h('button', { class: 'btn primary lg', disabled: doneToday }, icon('gift', 22), doneToday ? 'Hôm nay đã nhận' : 'Nhận quà hôm nay');
  btn.addEventListener('click', async () => {
    try {
      const r = await busy(btn, svc.checkin());
      setUser(r.user); audio.sfx('coins');
      const rect = btn.getBoundingClientRect(); confetti(rect.left + rect.width / 2, rect.top, 50);
      const rw = (r.reward ?? {}) as { coins?: number; gems?: number };
      toast(`Điểm danh thành công! ${rw.coins ? '+' + fmt(rw.coins) + ' xu ' : ''}${rw.gems ? '+' + rw.gems + ' kim cương' : ''}`.trim(), 'ok');
      renderGrid(todayIdx + 1, todayIdx, true);
      streakEl.textContent = `${r.user.checkinStreak} ngày`; streakEl.classList.add('pop-in');
      btn.disabled = true; replace(btn, icon('check', 22), 'Đã nhận, hẹn mai nhé!');
      onDone?.();
    } catch (e) { errToast(e); }
  });
  openModal({
    ribbon: 'Điểm danh mỗi ngày', wide: true, cls: 'checkin-modal',
    body: h('div', { class: 'checkin' },
      h('div', { class: 'checkin-sub' }, h('span', { class: 'ck-streak' }, icon('calendar', 20), 'Chuỗi hiện tại: ', streakEl), h('span', { class: 'ck-hint' }, 'Đăng nhập liên tục 7 ngày để nhận rương lớn!')),
      grid, h('div', { class: 'checkin-cta' }, btn)),
  });
}

/** Quest list items (used by lobby + result). */
export function questRewardChips(q: { coins: number; xp: number; gems?: number }): HTMLElement {
  return h('div', { class: 'q-rew' }, cur('coins', q.coins, 16), q.gems ? cur('gems', q.gems, 16) : null, h('span', { class: 'xp-chip' }, `+${q.xp} KN`));
}
