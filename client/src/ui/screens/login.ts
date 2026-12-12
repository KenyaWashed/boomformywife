import { h } from '../dom';
import { icon } from '../icons';
import { logo, characterStage } from '../artkit';
import { svc, isNetError } from '../services';
import { store, setUser } from '../state';
import { go, type ScreenDef } from '../router';
import { busy, toast, confirmDlg } from '../overlay';
import type { Look } from '../../../../shared/types';

const USER_RE = /^[a-z0-9_]{3,16}$/;

function field(label: string, input: HTMLInputElement, ic: string): { el: HTMLElement; err: HTMLElement; input: HTMLInputElement } {
  const err = h('div', { class: 'field-err', 'aria-live': 'polite' });
  const id = 'f_' + Math.random().toString(36).slice(2, 8);
  input.id = id;
  input.addEventListener('input', () => { input.classList.remove('invalid'); err.textContent = ''; });
  return { el: h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'input-wrap' }, icon(ic, 20), input), err), err, input };
}
function setErr(f: { err: HTMLElement; input: HTMLInputElement }, msg: string): boolean { f.err.textContent = msg; f.input.classList.toggle('invalid', !!msg); return !msg; }

export const loginScreen: ScreenDef = {
  id: 'login', chrome: 'none', music: 'menu', order: -1,
  render() {
    let tab: 'login' | 'register' = 'login';
    const uName = field('Tên đăng nhập', h('input', { class: 'input', autocomplete: 'username', placeholder: 'vd: bongbong_99', maxlength: '16', autocapitalize: 'off', spellcheck: 'false' }) as HTMLInputElement, 'user');
    const dName = field('Tên hiển thị', h('input', { class: 'input', autocomplete: 'nickname', placeholder: 'Tên mọi người sẽ thấy', maxlength: '16' }) as HTMLInputElement, 'star');
    const pass = field('Mật khẩu', h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: 'Ít nhất 6 ký tự' }) as HTMLInputElement, 'lock');
    const pass2 = field('Nhập lại mật khẩu', h('input', { class: 'input', type: 'password', autocomplete: 'new-password', placeholder: 'Gõ lại mật khẩu' }) as HTMLInputElement, 'lock');
    const eye = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Hiện mật khẩu', 'data-nosfx': '' }, icon('eye', 20));
    eye.addEventListener('click', () => { const show = pass.input.type === 'password'; pass.input.type = show ? 'text' : 'password'; pass2.input.type = pass.input.type; eye.replaceChildren(); eye.appendChild(icon(show ? 'eyeOff' : 'eye', 20)); });
    pass.el.querySelector('.input-wrap')!.appendChild(eye);
    const formErr = h('div', { class: 'form-err', role: 'alert' });
    const submit = h('button', { class: 'btn primary lg block', type: 'submit' }, icon('play', 20), h('span', { class: 'lbl' }, 'Vào game'));
    const regOnly = h('div', { class: 'col reg-only', style: 'gap:2px' }, dName.el, pass2.el);
    const tLogin = h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': 'true' }, 'Đăng nhập');
    const tReg = h('button', { class: 'tab', role: 'tab', type: 'button', 'aria-selected': 'false' }, 'Đăng ký');
    const setTab = (t: typeof tab) => {
      tab = t;
      tLogin.setAttribute('aria-selected', String(t === 'login')); tReg.setAttribute('aria-selected', String(t === 'register'));
      regOnly.style.display = t === 'register' ? '' : 'none';
      submit.querySelector('.lbl')!.textContent = t === 'login' ? 'Vào game' : 'Tạo tài khoản';
      pass.input.autocomplete = t === 'login' ? 'current-password' : 'new-password';
      formErr.textContent = '';
      for (const f of [uName, dName, pass, pass2]) setErr(f, '');
    };
    tLogin.onclick = () => setTab('login'); tReg.onclick = () => setTab('register');
    setTab('login');

    const validate = (): boolean => {
      let ok = true;
      const u = uName.input.value.trim().toLowerCase();
      ok = setErr(uName, !u ? 'Nhập tên đăng nhập nhé.' : !USER_RE.test(u) ? '3–16 ký tự: chữ thường không dấu, số hoặc _' : '') && ok;
      ok = setErr(pass, pass.input.value.length < 6 ? 'Mật khẩu cần ít nhất 6 ký tự.' : '') && ok;
      if (tab === 'register') {
        const d = dName.input.value.trim();
        ok = setErr(dName, d.length < 2 ? 'Tên hiển thị cần 2–16 ký tự.' : '') && ok;
        ok = setErr(pass2, pass2.input.value !== pass.input.value ? 'Mật khẩu nhập lại không khớp.' : '') && ok;
      }
      return ok;
    };

    const enter = (r: { user: any }) => { setUser(r.user); toast(`Chào mừng ${r.user.displayName}!`, 'ok'); go('lobby', { fresh: true }, { fade: true }); };
    const offlineOffer = async () => {
      if (await confirmDlg('Không kết nối được máy chủ', 'Bạn vẫn có thể chơi ngoại tuyến với máy (luyện tập). Tiến trình sẽ không được lưu.', 'Chơi ngoại tuyến', 'aqua', 'Thử lại sau')) {
        store.mode = 'mock'; enter(await svc.guest());
      }
    };

    const form = h('form', { class: 'login-form', novalidate: true },
      h('div', { class: 'tabs', role: 'tablist' }, tLogin, tReg),
      h('div', { class: 'col', style: 'gap:2px;margin-top:14px' }, uName.el, regOnly, pass.el),
      formErr, submit,
      h('div', { class: 'divider-or' }, 'hoặc'),
      h('button', { class: 'btn sun lg block guest-btn', type: 'button', onclick: async (e: Event) => {
        const b = e.currentTarget as HTMLButtonElement;
        try { enter(await busy(b, svc.guest())); } catch (err) { if (isNetError(err)) offlineOffer(); else formErr.textContent = (err as Error).message; }
      } }, icon('bolt', 20), 'Chơi thử không cần tài khoản'));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); formErr.textContent = '';
      if (!validate()) return;
      const u = uName.input.value.trim().toLowerCase();
      try {
        const r = await busy(submit, tab === 'login' ? svc.login(u, pass.input.value) : svc.register(u, pass.input.value, dName.input.value.trim()));
        enter(r);
      } catch (err) {
        if (isNetError(err)) offlineOffer();
        else formErr.textContent = (err as Error).message;
      }
    });

    const looks: Look[] = [
      { char: 'kiko', outfit: 'o_hoodie', hat: 'h_flower', color: 0 },
      { char: 'bao', outfit: 'o_sailor', hat: 'h_cap', color: 1 },
      { char: 'rex', outfit: 'o_basic', hat: 'h_none', color: 2 },
      { char: 'luna', outfit: 'o_astro', hat: 'h_halo', color: 4 },
    ];
    const hero = (lk: Look, cls: string) => h('div', { class: 'hero ' + cls }, characterStage(() => lk, 150), h('div', { class: 'hero-shadow' }));

    const el = h('div', { class: 'login' },
      h('div', { class: 'login-logo' }, logo(560, 170)),
      h('div', { class: 'login-tag' }, 'Thả bom nước, bẫy bong bóng, giành ngôi vô địch đảo!'),
      h('div', { class: 'login-stage' },
        h('div', { class: 'heroes left' }, hero(looks[0], 'h1'), hero(looks[1], 'h2')),
        h('div', { class: 'panel login-card' }, form),
        h('div', { class: 'heroes right' }, hero(looks[2], 'h3'), hero(looks[3], 'h4'))),
      h('div', { class: 'login-foot' }, h('span', { class: 'tag sun' }, 'Beta'), 'Boom MaiChin v0.1 · Trò chơi nguyên bản, hoàn toàn miễn phí'));
    return { el };
  },
};
