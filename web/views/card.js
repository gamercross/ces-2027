// 내 명함(R1 · R56 · R75): 이름(이나 별명)과 나만 있으면 된다. 적는 대로 위의 진행표 명함이 바로 바뀐다. 명함은 이 폰에만 남는다.
//   #/card       내 명함: 보여 주기 · 내려받기 · 고치기
//   #/card/show  화면 가득
//   #/card/edit  고치기. 명함이 없으면 어느 주소든 만들기다(환영 한 줄)
// 셈은 cardcode.js, 그리기는 cardface.js, 뒤집기와 화면 가득은 cardstage.js, 파일은 cardfile.js(받기를 누를 때만 불러온다).
// 명함 탭의 아래에 글자 크기 하나만 둔다(설정 탭은 뺐다).

import { el, cross } from '../dom.js';
import { getProfile, setProfile, TAGS } from '../store.js';
import { sizeGroup } from '../setrows.js';
import { createCardShell } from '../plancard.js';
import { ACCENTS, cardBase, cleanCard, codeIn, decodeCard, discordText, githubUrl, linkedinUrl, mailText, MAX, moveUrl, phoneText, ROWS, siteUrl } from '../cardcode.js';
import { qrOf } from '../cardface.js';
import { cardCss, createFlip, createShow, spoken } from '../cardstage.js';

const field = (label, input) => el('label', { class: 'field' }, el('span', { class: 'label', text: label }), input);

// 틀릴 수 있는 칸(주소 · 메일 · 전화): 틀리면 그 칸 바로 아래에 한 줄로 알린다. 칸을 떠날 때와 만들기를 누를 때 살핀다.
function linkField(label, input, check, why) {
  const error = el('span', { class: 'field-error', id: `${input.name}-error`, role: 'alert', hidden: true, text: why });
  input.setAttribute('aria-describedby', error.id);
  // 알림 줄은 이름표(label) 밖에 둔다: 화면 읽기 도구가 칸 이름과 알림을 섞어 읽지 않게.
  const node = el('div', { class: 'field' }, field(label, input), error);
  const ok = () => {
    const good = check(input.value) !== null;
    error.hidden = good;
    if (good) input.removeAttribute('aria-invalid'); else input.setAttribute('aria-invalid', 'true');
    return good;
  };
  input.addEventListener('change', ok);
  input.addEventListener('input', () => { if (!error.hidden) ok(); });
  return { node, input, ok };
}

// 말 고르기(한국어 · English). 명함의 글과, 만들 때는 걸어온 길의 적는 칸이 같이 바뀐다.
function langSegs(now, pick) {
  const buttons = [['ko', '한국어'], ['en', 'English']].map(([k, t]) => el('button', { class: 'seg', type: 'button', lang: k, text: t, 'aria-pressed': String(k === now), onclick: () => { for (const b of buttons) b.setAttribute('aria-pressed', String(b.lang === k)); pick(k); } }));
  return el('div', { class: 'segs nc-lang', role: 'group', 'aria-label': '명함의 말' }, buttons);
}

// ---- 만들기 · 고치기 ----
// 적던 것은 이 탭에만 잠깐 둔다(세션): 다른 탭에 다녀와도 남는다. 저장하거나 그만두면 지운다.
const DRAFT = 'ces2027.cardDraft';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } };
const keepDraft = (d) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* 막힌 폰이면 남기지 않는다 */ } };

// moved: 붙여 넣은 링크에서 읽은 명함("만든 명함 가져오기"). 칸만 채우고, 만들기를 눌러야 저장된다.
function form(profile, done, go, moved = null) {
  const first = !profile;
  const p = moved || readDraft() || profile || {};
  let lang = p.lang === 'en' ? 'en' : 'ko';
  const path = (Array.isArray(p.path) ? p.path : []).slice(0, ROWS).map((r) => ({ y: '', w: '', r: '', we: '', re: '', ...r }));
  const input = (name, attrs) => el('input', { name, autocomplete: 'off', ...attrs, value: typeof p[name] === 'string' ? p[name] : '' });
  const plain = { autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' };

  const nick = input('nick', { required: true, maxlength: MAX.nick, autocomplete: 'nickname', placeholder: '부르는 이름', enterkeyhint: 'next' });
  const nameEn = input('nameEn', { maxlength: MAX.nameEn, spellcheck: 'false', autocapitalize: 'words', placeholder: 'Seal Kim' });
  const line = input('line', { maxlength: MAX.line, placeholder: '예: 로봇과 AI를 보러 가요' });
  const lineEn = input('lineEn', { maxlength: MAX.lineEn, placeholder: 'Here for robots and AI' });
  const linkedin = linkField('링크드인', input('linkedin', { maxlength: 300, ...plain, inputmode: 'url', placeholder: '프로필 주소 또는 아이디' }), linkedinUrl, '프로필 주소(linkedin.com/in/…)나 그 끝의 아이디로 적어요.');
  const github = linkField('깃허브', input('github', { maxlength: 80, ...plain, inputmode: 'url', placeholder: '아이디 또는 주소' }), githubUrl, '아이디(영문 · 숫자 · -)나 github.com 주소로 적어요.');
  const discord = linkField('디스코드', input('discord', { maxlength: 80, ...plain, placeholder: '아이디 또는 초대 주소' }), discordText, '아이디나 discord.gg · discord.com 주소로 적어요.');
  const site = linkField('내 사이트', input('site', { maxlength: 120, ...plain, inputmode: 'url', placeholder: 'octocat.github.io' }), siteUrl, 'https 주소로 적어요. 앞의 https://는 빼도 돼요.');
  const mail = linkField('메일', input('mail', { type: 'email', maxlength: MAX.mail, ...plain, autocomplete: 'email', placeholder: 'seal@example.com' }), mailText, '메일 주소 꼴이 아니에요.');
  const phone = linkField('전화', input('phone', { type: 'tel', maxlength: MAX.phone, autocomplete: 'tel', placeholder: '+82 10-0000-0000' }), phoneText, '숫자와 + - ( )로 적어요.');
  const links = [linkedin, github, discord, site, mail, phone];
  // 전화는 한국어판에만 들어간다(영어판 화면 · QR · 연락처 파일에는 없다). 처음 보는 사람에게 번호가 가지 않게.
  phone.node.append(el('span', { class: 'hint', text: '한국어판에만 들어가요. 영어판에는 없어요.' }));
  // 메일이나 전화를 처음 적을 때 한 줄만.
  const seen = el('p', { class: 'note nc-seen', role: 'status', text: '' });
  const told = !!(profile?.mail || profile?.phone);
  const tell = () => { if (!told && (mail.input.value.trim() || phone.input.value.trim())) seen.textContent = 'QR을 찍은 사람은 여기 적은 것을 봐요.'; };
  mail.input.addEventListener('input', tell);
  phone.input.addEventListener('input', tell);

  const tags = el('div', { class: 'choices', role: 'radiogroup', 'aria-label': '나' },
    TAGS.map((t) => el('label', { class: 'choice' },
      el('input', { type: 'radio', name: 'tag', value: t.k, checked: p.tag === t.k }), el('span', { text: t.ko }))));
  const accents = el('div', { class: 'nc-accents', role: 'radiogroup', 'aria-label': '강조색' },
    ACCENTS.map((a) => el('label', { class: 'nc-accent', 'data-k': a.k },
      el('input', { type: 'radio', name: 'accent', value: a.k, checked: (p.accent || 'sun') === a.k, 'aria-label': a.ko }), el('span', {}))));
  const error = el('p', { class: 'error', role: 'alert', hidden: true });

  // 걸어온 길: 여섯 줄까지. 해 · 무엇 · 맡은 것. 무엇과 맡은 것은 지금 고른 말로 적는다.
  const rowsBox = el('ol', { class: 'nc-rows' });
  const more = el('button', { class: 'btn ghost nc-more', type: 'button', onclick: () => { path.push({ y: '', w: '', r: '', we: '', re: '' }); drawRows(); rowsBox.lastElementChild.querySelector('input').focus(); } });
  const hint = el('p', { class: 'hint' });
  function drawRows() {
    const en = lang === 'en';
    const [w, r] = en ? ['we', 're'] : ['w', 'r'];
    rowsBox.replaceChildren(...path.map((row, i) => {
      const cell = (key, label, attrs) => el('input', { value: row[key], 'aria-label': `${i + 1}째 줄 ${label}`, autocomplete: 'off', ...attrs, oninput: (ev) => { row[key] = ev.target.value; } });
      return el('li', { class: 'nc-row' },
        cell('y', '해', { class: 'nc-y', maxlength: MAX.y, placeholder: '2026' }),
        cell(w, en ? '무엇 (영어)' : '무엇', { class: 'nc-w', maxlength: MAX.w, placeholder: (en && row.w) || (en ? 'What' : '무엇') }),
        cell(r, en ? '맡은 것 (영어)' : '맡은 것', { class: 'nc-r', maxlength: MAX.r, placeholder: (en && row.r) || (en ? 'Role' : '맡은 것') }),
        el('button', { class: 'nc-x', type: 'button', 'aria-label': `${i + 1}째 줄 빼기`, onclick: () => { path.splice(i, 1); drawRows(); refresh(); (rowsBox.children[i] || rowsBox.lastElementChild)?.querySelector('input')?.focus(); if (!path.length) more.focus(); } }, cross()));
    }));
    more.hidden = path.length >= ROWS;
    more.textContent = path.length ? '한 줄 더' : '첫 줄 적기';
    hint.textContent = en ? '영어로 적어요. 비우면 한국어 그대로 보여요.' : '앞에서 뒤로, 여섯 줄까지. 영어판은 명함 아래 English를 누르고 적어요.';
  }

  const read = () => ({
    nick: nick.value.trim(), tag: node.querySelector('input[name=tag]:checked')?.value || '', line: line.value.trim(),
    linkedin: linkedin.input.value.trim(), github: github.input.value.trim(), discord: discord.input.value.trim(),
    nameEn: nameEn.value.trim(), lineEn: lineEn.value.trim(), path: path.filter((r) => r.w.trim() || r.we.trim() || r.r.trim() || r.re.trim()),
    site: site.input.value.trim(), mail: mail.input.value.trim(), phone: phone.input.value.trim(), phoneEn: p.phoneEn === true,
    accent: node.querySelector('input[name=accent]:checked')?.value || 'sun', lang, qr: p.qr === 'linkedin' ? 'linkedin' : 'card',
  });

  // 위의 명함: 적는 대로 바뀐다. QR은 손이 멈추면 다시 만든다(느린 폰에서 글자가 밀리지 않게).
  const shown = () => { const c = cleanCard(read()); return { ...c, nick: c.nick || '이름' }; };
  const flip = createFlip({ card: cleanCard({ ...p, nick: p.nick || '이름' }), lang, qr: null });
  const live = el('div', { class: 'nc-live' }, flip.node);
  let idle = 0;
  function paintQr() { clearTimeout(idle); const c = shown(); flip.set({ qr: qrOf({ ...c, lang }, p.qr) }); }
  // 처음 만들 때: 빈 칸이면 새 판 띠를 보이고, 적거나 고른 것이 있으면 숨긴다(app.js). 고칠 때는 늘 숨긴다.
  function mark() {
    const { lang: _l, accent, qr: _q, phoneEn: _p, path: _r, ...words } = read();
    node.toggleAttribute('data-unsaved', path.length > 0 || lang !== 'ko' || accent !== 'sun' || Object.values(words).some(Boolean));
  }
  function refresh() {
    mark();
    flip.set({ card: shown(), lang });
    keepDraft({ ...read(), path });
    clearTimeout(idle);
    idle = setTimeout(() => { if (live.isConnected) paintQr(); }, 250);
  }

  // 만든 명함 가져오기: 다른 폰 · 다른 브라우저에서 만든 명함의 링크를 붙이면 칸이 채워진다. 붙인 글은 남이 만든 것이라고 본다(codeIn → decodeCard).
  const bring = el('div', { class: 'nc-bring' });
  const bringSay = el('p', { class: 'note', role: 'status', text: moved ? `링크에 담긴 것으로 채웠어요. 보고 "${profile ? '명함 고치기 끝"을' : '명함 만들기"를'} 눌러야 저장돼요.` : '' });
  const bringBtn = el('button', { class: 'nc-btn', type: 'button', text: '만든 명함 가져오기', onclick: () => {
    const box = el('input', { autocomplete: 'off', ...plain, inputmode: 'url', placeholder: '명함 링크를 붙여요' });
    const why = el('span', { class: 'field-error', id: 'bring-error', role: 'alert', hidden: true, text: '명함 링크를 읽지 못했어요. 링크를 통째로 다시 복사해 붙여요.' });
    box.setAttribute('aria-describedby', why.id);
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.preventDefault(); });
    box.addEventListener('input', (ev) => {
      ev.stopPropagation(); // 이 칸은 명함이 아니다
      const card = decodeCard(codeIn(box.value));
      why.hidden = !!card || !box.value.trim();
      if (why.hidden) box.removeAttribute('aria-invalid'); else box.setAttribute('aria-invalid', 'true');
      if (!card) return;
      const next = { ...card, qr: p.qr };
      keepDraft(next);
      const filled = form(profile, done, go, next);
      clearTimeout(idle);
      node.replaceWith(filled);
      filled.querySelector('.nc-bring [role=status]').scrollIntoView({ block: 'center' });
    });
    bringSay.textContent = '';
    bringBtn.replaceWith(el('div', { class: 'field' }, field('만든 명함 가져오기', box), why));
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'center' }); // 아래 탭에 가리지 않게
  } });
  bring.append(bringBtn, bringSay);

  // 처음 만들 때는 말 · 강조색을 단추 아래에 둔다: 작은 폰에서도 만들기 단추까지 한 화면에 든다.
  const tools = el('div', { class: 'nc-tools' }, langSegs(lang, (k) => { lang = k; drawRows(); refresh(); paintQr(); }), accents);
  const node = el('form', { class: first ? 'form big nc-form nc-first' : 'form big nc-form', novalidate: true },
    el('div', { class: 'nc-head' },
      first ? el('p', { class: 'welcome', text: '환영해요. CES 2027 준비 지도예요.' }) : null,
      el('h1', { text: profile ? '명함 고치기' : '명함부터 만들어요' })),
    live,
    first ? null : tools,
    el('div', { class: 'panel nc-fields' },
      field('이름이나 별명', nick),
      el('div', { class: 'field' }, el('span', { class: 'label', text: '나' }), tags),
      error,
      // 필수 둘 다음에 바로 단추: 스크롤 없이 한 화면에서 만든다. 선택 칸은 그 아래에 둔다.
      el('div', { class: 'dock' },
        el('button', { class: 'btn', type: 'submit', text: profile ? '명함 고치기 끝' : '명함 만들기' }),
        profile
          ? el('button', { class: 'btn ghost', type: 'button', text: '그만두기', onclick: () => { keepDraft(null); done(profile); } })
          : el('button', { class: 'btn ghost', type: 'button', text: '나중에', onclick: () => { sessionStorage.setItem('ces2027.introLater', '1'); go('#/find'); } })),
      el('p', { class: 'note', text: '이 폰에만 남아요. QR로 보여 줄 때만 상대가 읽어요.' }),
      bring),
    first ? tools : null,
    el('div', { class: 'panel nc-fields', 'data-face': 'front' },
      el('h2', { class: 'optional', text: '더 적기 (선택)' }),
      field('한 줄', line),
      field('영어 이름', nameEn),
      field('한 줄 (영어)', lineEn)),
    el('div', { class: 'panel nc-fields', 'data-face': 'back' },
      el('h2', { text: '걸어온 길 (선택)' }), hint, rowsBox, more),
    el('div', { class: 'panel nc-fields', 'data-face': 'back' },
      el('h2', { text: '연락처 (선택)' }),
      ...links.map((l) => l.node), seen));

  // 적고 있는 칸이 있는 면을 보인다.
  node.addEventListener('focusin', (ev) => { const side = ev.target.closest('[data-face]')?.dataset.face || (ev.target.name === 'nick' ? 'front' : ''); if (side && side !== flip.side) flip.turn(side); });
  node.addEventListener('input', refresh);
  node.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fail = (msg, box) => { error.textContent = msg; error.hidden = false; box?.focus(); };
    const next = read();
    if (!next.nick) return fail('이름이나 별명을 적어요.', nick);
    if (!next.tag) return fail('나를 하나 골라요 (학생 · 취준생 · 정년 · 장년).', node.querySelector('input[name=tag]'));
    // 주소 칸은 그 칸 아래에 알린다. 틀린 칸을 다 표시하고 첫 칸으로 간다.
    const wrong = links.filter((l) => !l.ok());
    if (wrong.length) { error.hidden = true; wrong[0].input.focus(); return; }
    if (!setProfile(next)) return fail('이 폰에 저장하지 못했어요. 사생활 보호 창이면 보통 창으로 다시 열어요.');
    keepDraft(null);
    done(next, first);
  });
  drawRows();
  mark();
  tell();
  setTimeout(paintQr, 0);
  return node;
}

// ---- 내려받기 판 ---- 열 때 파일을 미리 만든다: 누른 손길 안에서 바로 폰의 나누기 판을 띄워야 한다.
function openFiles(shell, profile, from) {
  const card = cleanCard(profile);
  const { lang } = card;
  const status = el('p', { class: 'note', role: 'status' });
  const say = { shared: '건넸어요.', cancel: '그만뒀어요.', saved: '받았어요. 폰의 "다운로드"에 있어요.', hold: '', inapp: '파일이 안 보이면 크롬이나 사파리로 열어 다시 받아요.', copied: '링크를 복사했어요. 붙여 넣어 보내요.' };
  const row = (title, sub, label) => {
    const button = el('button', { class: 'pick', type: 'button', text: label, 'aria-label': `${title} ${label}`, disabled: true });
    return { button, node: el('li', { class: 'setrow' }, el('div', { class: 'setrow-main' }, el('b', { text: title }), el('span', { class: 'setrow-state', text: sub })), button) };
  };
  const png = row('그림', '', '받기');
  const pdf = row('인쇄용 PDF', '', '받기');
  const vcf = row('연락처 파일', '', '받기');
  const link = row('보내기', '', '보내기');
  const move = row('다른 폰으로 옮기기', card.phone ? '전화번호까지 다 들어 있어요. 내 폰에만 보내요' : '적은 것이 다 들어 있어요. 내 폰에만 보내요', '보내기');
  const manual = el('input', { class: 'nc-url', readonly: true, hidden: true, 'aria-label': '명함 링크', onfocus: (ev) => ev.target.select() });
  shell.open([
    el('div', { class: 'pcard-top' }, el('h2', { class: 'pcard-tools-title', text: '내려받기' }), el('button', { class: 'btn ghost pcard-close', type: 'button', text: '닫기', onclick: () => shell.close() })),
    el('p', { class: 'note', text: `${lang === 'en' ? '영어판' : '한국어판'}으로 받아요. 모두 이 폰 안에서 만들어요.` }),
    el('ul', { class: 'setlist' }, png.node, pdf.node, vcf.node, link.node, move.node), manual, status], from);
  (async () => {
    const F = await import('../cardfile.js');
    const qr = qrOf(card, profile.qr);
    const whole = qrOf(card, 'card');
    const ready = (r, run) => { r.button.disabled = false; r.button.addEventListener('click', async () => { r.button.disabled = true; try { const how = await run(); status.textContent = say[how] ?? ''; } catch { status.textContent = '만들지 못했어요. 다시 눌러 봐요.'; } r.button.disabled = false; }); };
    const send = async (url, title) => { const how = await F.sendLink(url, title); manual.hidden = how !== 'show'; if (how === 'show') { manual.value = url; manual.focus(); } return how; };
    say.show = '이 링크를 복사해 보내요.';
    ready(link, () => send(whole.url, card.nick));
    const bringIt = '다른 폰에서 "만든 명함 가져오기"를 누르고 붙여요.';
    Object.assign(say, { 'move-shared': `건넸어요. ${bringIt}`, 'move-copied': `복사했어요. ${bringIt}`, 'move-show': `이 링크를 복사해요. ${bringIt}`, 'move-cancel': say.cancel });
    ready(move, async () => `move-${await send(moveUrl(profile, cardBase()), '내 명함 옮기기')}`);
    const vcfFile = F.vcfFile(card, lang, whole);
    ready(vcf, () => F.give([vcfFile]));
    const images = await F.pngFiles(card, lang, qr);
    ready(png, () => F.give(images, { image: true, words: F.HOLD.ko }));
    const paper = await F.pdfFile(card, lang, qr);
    ready(pdf, () => F.give([paper]));
  })().catch(() => { status.textContent = '파일을 만들지 못했어요. 닫고 다시 열어요.'; });
}

// ---- 내 명함 ----
function mine(profile, edit, go, first) {
  let lang = cleanCard(profile).lang;
  const card = () => cleanCard({ ...profile, lang });
  const shell = createCardShell();
  shell.node.firstElementChild.setAttribute('aria-label', '내려받기');
  const flip = createFlip({ card: card(), lang, qr: qrOf(card(), profile.qr) });
  const open = el('button', { class: 'nc-open', type: 'button', onclick: () => go('#/card/show') }, flip.node);
  const what = el('p', { class: 'note', role: 'status' });
  const store = (more) => { profile = { ...profile, ...more }; setProfile(profile); };
  function paint() {
    const c = card(), qr = qrOf(c, profile.qr);
    flip.set({ card: c, lang, qr });
    open.setAttribute('aria-label', `명함 크게 보여 주기. ${spoken(c, 'front', lang)}`);
    what.textContent = qr.kind === 'linkedin' ? 'QR을 찍으면 링크드인만 열려요.'
      : qr.small.rows === qr.all ? 'QR을 찍으면 앱이 없는 사람에게도 이 명함이 열려요.'
      : !qr.rows ? '글이 길어 QR에는 이름과 연락처만 담겨요.'
      : `작은 QR에는 이름과 연락처가, 크게 띄운 QR에는 걸어온 길${qr.rows < qr.all ? ` ${qr.rows}줄` : ''}까지 담겨요.`;
  }
  const picks = [['card', '명함 통째로'], ['linkedin', '링크드인만']].map(([k, t]) => el('button', { class: 'seg', type: 'button', 'data-qr': k, text: t, onclick: () => { store({ qr: k }); drawPicks(); paint(); } }));
  const drawPicks = () => { for (const b of picks) b.setAttribute('aria-pressed', String(b.dataset.qr === (profile.qr === 'linkedin' ? 'linkedin' : 'card'))); };
  drawPicks();
  paint();
  const flipBtn = el('button', { class: 'nc-btn', type: 'button', text: '뒤집기', onclick: () => flip.turn() });
  const down = el('button', { class: 'btn ghost', type: 'button', text: '내려받기', onclick: (ev) => openFiles(shell, profile, ev.currentTarget) });
  return el('div', { class: 'page nc-page' },
    el('section', { class: 'head' }, el('h1', { text: first ? '명함이 만들어졌어요' : '내 명함' })),
    el('section', { class: 'nc-stage' }, open, el('div', { class: 'nc-under' }, langSegs(lang, (k) => { lang = k; store({ lang: k }); paint(); }), flipBtn)),
    el('section', { class: 'panel nc-acts' },
      el('button', { class: 'btn', type: 'button', text: '보여 주기', onclick: () => go('#/card/show') }),
      el('div', { class: 'nc-pair' }, down, el('button', { class: 'btn ghost', type: 'button', text: '명함 고치기', onclick: edit })),
      first ? el('a', { class: 'btn ghost', href: '#/find', text: '지도로' }) : null),
    el('section', { class: 'panel' },
      card().linkedin ? el('h2', { text: 'QR에 담을 것' }) : null,
      card().linkedin ? el('div', { class: 'segs', role: 'group', 'aria-label': 'QR에 담을 것' }, picks) : null,
      what,
      el('p', { class: 'note', text: '적은 것은 이 폰에만 있어요. 인터넷이 없어도 보여 줄 수 있어요.' })),
    el('section', { class: 'panel nc-text' }, sizeGroup()),
    shell.node);
}

export async function render({ go, rest = [], reframe }) {
  await cardCss();
  const profile = getProfile();
  // 화면 가득: 내 명함에서 온다. 닫으면 온 곳으로 돌아간다.
  if (profile && rest[0] === 'show') {
    const card = cleanCard(profile);
    const show = createShow({ card, lang: card.lang, mode: profile.qr, onLang: (lang) => setProfile({ ...getProfile(), lang }), done: () => { if (history.state?.d > 0) history.back(); else go('#/card'); } });
    const at = location.hash;
    window.addEventListener('hashchange', () => show.stop(), { once: true });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (location.hash === at && show.node.isConnected) show.start(); }));
    return show.node;
  }
  const holder = el('div');
  const edit = (p) => { holder.replaceChildren(form(p, showCard, go)); window.scrollTo(0, 0); };
  const showCard = (p, first = false) => {
    holder.replaceChildren(mine(p, () => edit(getProfile() || p), go, first));
    window.scrollTo(0, 0);
    // 처음 만든 직후: 주소(#/card)는 그대로라 탭 표시를 다시 칠한다(만드는 동안엔 켜진 탭이 없었다).
    if (first) reframe?.();
  };
  if (!profile) edit(null);
  else if (rest[0] === 'edit') edit(profile);
  else showCard(profile);
  return holder;
}
