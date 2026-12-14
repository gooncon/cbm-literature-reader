const $ = (id) => document.getElementById(id);
const perPage = 20;
const CHAPTERS = { '1.1': '1.1 构造演化史', '1.2': '1.2 储层特征评价', '1.3': '1.3 可改造性评价' };
const CHAPTER_SECTIONS = {
  '1.2.1': '煤岩煤质', '1.2.2': '含气性', '1.2.3': '地层压力', '1.2.4': '孔渗性特征', '1.2.5': '地温',
  '1.3.1': '煤层结构', '1.3.2': '天然裂隙', '1.3.3': '脆性与塑性', '1.3.4': '岩石力学特征', '1.3.5': '地应力',
};
const state = { papers: [], page: 1, view: 'all', query: '' };

function chapterLabel(code) {
  return CHAPTERS[code] || (CHAPTER_SECTIONS[code] ? code + ' ' + CHAPTER_SECTIONS[code] : String(code));
}

function chapterList(paper) {
  if (Array.isArray(paper.chapters) && paper.chapters.length) return paper.chapters;
  return paper.chapter ? [paper.chapter] : [];
}

function node(tag, value, classes) {
  const element = document.createElement(tag);
  if (value != null) element.textContent = value;
  if (classes) element.className = classes;
  return element;
}

function button(label, action, classes) {
  const b = node('button', label, classes);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
}

function link(label, path, classes) {
  const a = node('a', label, classes);
  a.href = path;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

let figureDialog = null;
function openFigure(src, label) {
  if (!figureDialog) {
    figureDialog = node('dialog', null, 'figure-dialog');
    figureDialog.id = 'figureDialog';
    const top = node('header', null, 'dialog-top');
    top.append(node('span', '原图查看'));
    const close = button('×', () => figureDialog.close(), 'close');
    close.setAttribute('aria-label', '关闭原图');
    top.append(close);
    const body = node('div', null, 'figure-dialog-body');
    const image = node('img');
    image.alt = '文献原图大图';
    const caption = node('p', null, 'figure-dialog-caption');
    body.append(image, caption);
    figureDialog.append(top, body);
    figureDialog.addEventListener('click', event => {
      if (event.target === figureDialog) figureDialog.close();
    });
    document.body.append(figureDialog);
  }
  figureDialog.querySelector('img').src = src;
  figureDialog.querySelector('.figure-dialog-caption').textContent = label || '文献原图';
  figureDialog.showModal();
}

async function request(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('馆藏读取失败');
  return response;
}

function view(next) {
  state.view = next;
  state.page = 1;
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === next));
  render();
}

function createCard(paper) {
  const card = node('article', null, 'paper-card');
  const content = node('div');
  const title = node('h3', null, 'paper-title');
  title.append(button(paper.title, () => read(paper.id)));
  content.append(title);
  if (paper.titleZh) content.append(node('p', paper.titleZh, 'title-translation'));
  if (paper.subtitle) content.append(node('p', paper.subtitle, 'finding'));
  const bibliographic = [paper.authors, paper.journal, paper.year, paper.doi].filter(Boolean).join('  /  ');
  if (bibliographic) content.append(node('p', bibliographic, 'paper-meta'));
  const foot = node('div', null, 'card-foot');
  const chapters = chapterList(paper);
  if (paper.guide) {
    const label = chapters.length ? `图文导读 ${chapters.join(' + ')}` : '图文导读';
    foot.append(node('span', `${label} · ${String(paper.number).padStart(2, '0')}`, 'badge'));
  }
  if (paper.deep) {
    const counts = paper.deepCounts || {};
    const extras = [counts.tableShots ? `${counts.tableShots} 表截图` : '', counts.formulas ? `${counts.formulas} 公式` : ''].filter(Boolean).join(' · ');
    const badge = node('span', `详细精读 ${counts.sections || 0} 节${counts.figures ? ' · ' + counts.figures + ' 幅授权图' : ''}${extras ? ` · ${extras}` : ''}`, 'badge deep');
    badge.title = '打开详情，在“详细精读”页签查看';
    foot.append(badge);
  }
  if (paper.pdfUrl) foot.append(pdfLink(paper, 'pdf-link'));
  if (paper.publicationUrl) foot.append(link('期刊页面', paper.publicationUrl, 'pdf-link'));
  content.append(foot);
  card.append(content);
  return card;
}

function render() {
  const query = state.query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const [year, chapter] = ['year', 'chapter'].map(id => $(id).value);
  const matching = state.papers.filter(p => {
    if (state.view === 'guides' && !p.deep) return false;
    if (state.view === 'pdfs' && !p.pdfUrl) return false;
    if (chapter === 'unassigned') {
      if (chapterList(p).length) return false;
    } else if (chapter && !chapterList(p).includes(chapter) && !p.chapterSections?.includes(chapter)) return false;
    const evidence = evidenceIndex?.[p.id];
    return query.every(term => p.searchText.includes(term) || evidence?.includes(term));
  });
  const yearOf = paper => String(paper.year || 'unknown');
  const yearCounts = new Map();
  for (const paper of matching) {
    const key = yearOf(paper);
    yearCounts.set(key, (yearCounts.get(key) || 0) + 1);
  }
  for (const option of $('year').options) {
    const label = option.value === '' ? '全部年份' : option.value === 'unknown' ? '年份未核' : option.value;
    const count = option.value === '' ? matching.length : (yearCounts.get(option.value) || 0);
    option.textContent = `${label}（${count.toLocaleString('zh-CN')} 篇）`;
  }
  const results = year ? matching.filter(p => yearOf(p) === year) : matching;
  const sort = $('sort').value;
  results.sort((a, b) => {
    if (sort === 'guides' && (a.number || b.number)) return (a.number ?? Infinity) - (b.number ?? Infinity);
    if (sort === 'oldest') return (a.year ?? Infinity) - (b.year ?? Infinity) || a.title.localeCompare(b.title, 'zh-CN');
    return (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title, 'zh-CN');
  });
  const maxPage = Math.max(1, Math.ceil(results.length / perPage));
  state.page = Math.min(state.page, maxPage);
  $('pageJump').hidden = maxPage <= 1;
  $('pageNumber').max = maxPage;
  $('pageNumber').value = state.page;
  const offset = (state.page - 1) * perPage;
  $('matchCount').textContent = results.length ? `共 ${results.length.toLocaleString('zh-CN')} 篇 · 显示 ${offset + 1}–${Math.min(offset + perPage, results.length)}` : '共 0 篇';
  $('results').replaceChildren(...results.slice(offset, offset + perPage).map(createCard));
  if (!results.length) $('results').append(node('p', '没有匹配的文献。可以调整检索词或筛选条件。', 'empty-state'));
  $('pagination').replaceChildren();
  if (maxPage > 1) {
    const prev = button('上一页', () => goToPage(state.page - 1));
    const next = button('下一页', () => goToPage(state.page + 1));
    prev.disabled = state.page === 1;
    next.disabled = state.page === maxPage;
    $('pagination').append(prev, node('span', `第 ${state.page} / ${maxPage} 页`), next);
  }
}

function goToPage(page) {
  state.page = page;
  render();
  $('matchCount').scrollIntoView({block: 'nearest'});
}

function appendFormatted(element, text, runs, skip = 0) {
  if (!runs?.length) {
    element.append(document.createTextNode(text.slice(skip)));
    return element;
  }
  for (const run of runs) {
    const value = run.text.slice(skip);
    if (value) element.append(run.bold ? node('strong', value, 'text-emphasis') : document.createTextNode(value));
    skip = Math.max(0, skip - run.text.length);
  }
  return element;
}

function appendGuide(parent, blocks, paper) {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === 'heading') {
      parent.append(node('h3', b.text));
    } else if (b.kind === 'figure') {
      const figure = node('figure');
      const img = node('img');
      const next = blocks[i + 1];
      img.src = `./figures/${encodeURIComponent(b.src)}`;
      img.alt = next?.kind === 'caption' ? next.text : '文献导读原图';
      img.loading = 'lazy';
      const full = link('', b.large ? './figures/' + encodeURIComponent(b.large) : img.src);
      full.setAttribute('aria-label', '查看原图大图');
      full.addEventListener('click', event => {
        event.preventDefault();
        openFigure(full.href, img.alt);
      });
      full.append(img);
      figure.append(full);
      if (next?.kind === 'caption') { figure.append(node('figcaption', next.text, 'caption')); i++; }
      parent.append(figure);
    } else if (b.kind === 'figureSource') {
      const page = b.pdfPage || b.page;
      const hint = node('p', '可在原刊图表区查看' + (page ? '（审读版本 PDF 第 ' + page + ' 页）。' : '。'), 'source-note');
      if (paper.pdfPages && Number.isInteger(page) && page > 0 && page <= paper.pdfPages) {
        hint.append(pdfLink(paper, '', page));
      } else if (paper.pdfUrl) {
        hint.append(pdfLink(paper));
      } else if (paper.publicationUrl) {
        hint.append(link('前往期刊', paper.publicationUrl));
      }
      parent.append(hint);
    } else if (b.kind === 'table') {
      const container = node('div', null, 'table-wrap');
      const table = node('table');
      b.rows.forEach((row, n) => {
        const tr = node('tr');
        row.forEach(text => tr.append(node(n ? 'td' : 'th', text)));
        table.append(tr);
      });
      container.append(table);
      parent.append(container);
    } else {
      const p = node('p', null, b.kind === 'caption' ? 'caption' : '');
      if (b.label) p.append(node('strong', `${b.label}　`));
      p.append(document.createTextNode(b.text));
      parent.append(p);
    }
  }
}

function appendDeep(parent, blocks, paper) {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === 'heading') {
      const heading = appendFormatted(node(b.level === 2 ? 'h4' : 'h3'), b.text, b.runs);
      if (b.level !== 2 && b.chapters && b.chapters.length) {
        const chips = node('span', null, 'chapter-chips');
        b.chapters.forEach(code => chips.append(node('span', code, 'chip')));
        heading.append(chips);
      }
      parent.append(heading);
    } else if (b.kind === 'figure') {
      const figure = node('figure');
      figure.id = `fig-${paper.id}-${i + 1}`;
      if (b.figNo) figure.dataset.figNo = String(b.figNo);
      if (b.role === 'formula') figure.classList.add('formula-figure');
      if (b.tableFigure || b.role === 'table') figure.classList.add('table-figure');
      if (b.wide) figure.classList.add('wide-figure');
      if (b.microFigure) figure.classList.add('microstructure-figure');
      if (b.role === 'abstract') figure.classList.add('abstract-figure');
      const img = node('img');
      img.src = `./figures/${encodeURIComponent(b.src)}`;
      img.alt = b.alt || '文献原图';
      img.loading = 'lazy';
      const full = link('', b.large ? './figures/' + encodeURIComponent(b.large) : img.src);
      full.setAttribute('aria-label', '查看原图大图');
      full.addEventListener('click', event => {
        event.preventDefault();
        openFigure(full.href, img.alt);
      });
      full.append(img);
      figure.append(full);
      if (blocks[i + 1]?.kind === 'caption' && (blocks[i + 1].role === 'figure' || blocks[i + 1].role === 'table' || blocks[i + 1].role === 'formula')) {
        const caption = blocks[i + 1];
        const capNode = appendFormatted(node('figcaption', null, 'caption'), caption.text, caption.runs);
        if (caption.role === 'formula') capNode.classList.add('formula-caption');
        figure.append(capNode);
        i += 1;
      }
      if (blocks[i + 1]?.kind === 'caption' && blocks[i + 1].role === 'source') {
        const source = blocks[i + 1];
        figure.append(appendFormatted(node('p', null, 'source-note'), source.text, source.runs));
        i += 1;
      }
      const page = Number(b.pdfPage ?? b.page);
      if (b.credit) {
        const attribution = node('p', '摘图与网页缩放 · ' + b.credit.credit + ' · ', 'source-note');
        attribution.append(link('期刊原图', b.credit.article), document.createTextNode(' · '),
          link(b.credit.licenseName, b.credit.licenseUrl));
        figure.append(attribution);
      }
      if (paper.pdfPages && Number.isInteger(page) && page > 0 && page <= paper.pdfPages) {
        figure.append(pdfLink(paper, 'figure-page-link', page));
      }
      parent.append(figure);
    } else if (b.kind === 'figureSource') {
      const page = b.pdfPage || b.page;
      const hint = node('p', '可在原刊图表区查看' + (page ? '（审读版本 PDF 第 ' + page + ' 页）。' : '。'), 'source-note');
      if (paper.pdfPages && Number.isInteger(page) && page > 0 && page <= paper.pdfPages) {
        hint.append(pdfLink(paper, '', page));
      } else if (paper.pdfUrl) {
        hint.append(pdfLink(paper));
      } else if (paper.publicationUrl) {
        hint.append(link('前往期刊', paper.publicationUrl));
      }
      parent.append(hint);
    } else if (b.kind === 'table') {
      const container = node('div', null, 'table-wrap');
      const table = node('table');
      const cols = Math.max(...b.rows.map(row => row.length));
      table.style.minWidth = `${Math.min(760, Math.max(320, cols * 118))}px`;
      b.rows.forEach((row, n) => {
        const tr = node('tr');
        row.forEach((text, column) => tr.append(appendFormatted(node(n ? 'td' : 'th'), text, b.cellRuns?.[n]?.[column])));
        table.append(tr);
      });
      container.append(table);
      parent.append(container);
    } else if (b.kind === 'callout') {
      const box = node('aside', null, b.voice === 'paper' ? 'callout paper' : 'callout');
      box.append(node('strong', b.label));
      if (b.text) box.append(appendFormatted(node('p', null, 'callout-body'), b.text, b.runs));
      parent.append(box);
    } else if (b.kind === 'list') {
      const ordered = Boolean(b.ordered);
      const list = node(ordered ? 'ol' : 'ul', null, 'reading-list');
      while (i < blocks.length && blocks[i].kind === 'list' && Boolean(blocks[i].ordered) === ordered) {
        const item = blocks[i];
        const prefix = ordered ? item.text.match(/^(\d+)[.、]\s*/) : null;
        const li = appendFormatted(node('li'), item.text, item.runs, prefix?.[0].length || 0);
        if (prefix) li.value = Number(prefix[1]);
        list.append(li);
        i += 1;
      }
      i -= 1;
      parent.append(list);
    } else {
      const p = node('p', null, b.kind === 'caption' ? 'caption' : '');
      if (b.label) p.append(node('strong', `${b.label}　`));
      appendFormatted(p, b.text, b.runs);
      parent.append(p);
    }
  }
}

async function read(id) {
  const panel = $('paper');
  panel.replaceChildren(node('p', '正在读取文献…'));
  if (!$('reader').open) $('reader').showModal();
  try {
    const paper = await (await request(`./data/papers/${encodeURIComponent(id)}.json`)).json();
    if (!$('reader').open) return;
    panel.replaceChildren();
    id = paper.id;
    const deep = paper.deep;
    const chapters = chapterList(paper);
    let mode = deep ? 'deep' : 'brief';

    if (chapters.length) {
      const badges = node('div', null, 'reading-badges');
      chapters.forEach(code => badges.append(node('span', chapterLabel(code), 'badge')));
      if (deep) badges.append(node('span', '详细精读已入库', 'badge deep'));
      panel.append(badges);
    }

    const tabs = node('div', null, 'reading-tabs');
    const briefTab = button('简明导读', () => { mode = 'brief'; paint(); }, 'reading-tab');
    const deepTab = button(deep ? `详细精读（${deep.counts.sections} 节${deep.counts.figures ? ' · ' + deep.counts.figures + ' 幅授权图' : ''}${deep.counts.tableShots ? ` · ${deep.counts.tableShots} 表截图` : ''}${deep.counts.formulas ? ` · ${deep.counts.formulas} 公式` : ''}）` : '详细精读', () => { mode = 'deep'; paint(); }, 'reading-tab');
    briefTab.disabled = !paper.guide;
    deepTab.disabled = !deep;
    tabs.append(briefTab, deepTab);
    panel.append(tabs);

    const sheet = node('div', null, 'reading');
    panel.append(sheet);

    function paint() {
      briefTab.setAttribute('aria-pressed', String(mode === 'brief'));
      deepTab.setAttribute('aria-pressed', String(mode === 'deep'));
      sheet.replaceChildren();
      const deepMode = mode === 'deep' && deep;
      sheet.append(node('h2', deepMode ? deep.title : (paper.guide?.title || paper.title), 'reading-title'));
      if (paper.titleZh) sheet.append(node('p', paper.titleZh, 'title-translation'));
      const subtitle = deepMode ? deep.subtitle : paper.guide?.subtitle;
      if (subtitle) sheet.append(node('p', subtitle, 'reading-subtitle'));
      const meta = node('p', null, 'paper-meta');
      if (deepMode) {
        meta.textContent = [deep.authors, deep.citation].filter(Boolean).join('　');
      } else {
        meta.textContent = paper.guide?.citation || [paper.authors, paper.journal, paper.year].filter(Boolean).join('  /  ');
      }
      if (paper.doi) meta.append(document.createTextNode(`　DOI ${paper.doi}`));
      sheet.append(meta);
      if (deepMode) {
        sheet.append(node('p', '精读 ' + deep.counts.sections + ' 节，整理表 ' + deep.counts.tables + ' 张。网页内可见的原图已标出处与许可，其余图可在原刊查阅。', 'deep-note'));
      }
      const links = node('div', null, 'reading-links');
      if (paper.publicationUrl) links.append(link('打开期刊原文', paper.publicationUrl, 'secondary'));
      if (paper.pdfUrl) links.prepend(pdfLink(paper, 'secondary'));
      const detailLink = new URL('./', document.baseURI);
      detailLink.searchParams.set('paper', paper.id);
      links.append(link('当前文章的独立链接', detailLink.href, 'secondary'));
      sheet.append(links);
      if (paper.pdfLicense) {
        const source = node('p', '出版原件 · 按期刊许可提供 · ', 'source-note');
        source.append(link(paper.pdfLicense, paper.pdfLicenseUrl));
        sheet.append(source);
      } else if (deepMode && !paper.pdfUrl) {
        sheet.append(node('p', '暂无可公开直读的 PDF，原文可按题名或 DOI 检索。', 'source-note'));
      }
      if (paper.versions?.length) {
        const box = node('div', null, 'version-links');
        paper.versions.forEach(version => {
          box.append(node('h3', '同一著作的英文译本'));
          box.append(node('p', version.title, 'paper-meta'));
          box.append(node('p', `中文译名：${version.titleZh}　DOI ${version.doi}　原文 ${version.pages} 页`, 'paper-meta'));
          const row = node('div', null, 'reading-links');
          if (version.publicationUrl) row.append(link('打开英文原文', version.publicationUrl, 'secondary'));
          box.append(row);
          if (version.note) box.append(node('p', version.note, 'deep-note'));
        });
        sheet.append(box);
      }
      if (paper.versionOf) {
        const back = node('div', null, 'reading-links');
        back.append(button('查看中文主条目精读', () => read(paper.versionOf), 'secondary'));
        sheet.append(back);
      }
      if (deepMode) {
        appendDeep(sheet, deep.blocks, paper);
        if (deep.pending && deep.pending.length) {
          sheet.append(node('h3', '待核与使用边界'));
          const list = node('ul', null, 'reading-list');
          deep.pending.forEach(item => list.append(node('li', item)));
          sheet.append(list);
        }
        Object.entries(deep.chapterNotes || {}).forEach(([code, note]) => {
          sheet.append(node('p', `${chapterLabel(code)}　${note}`, 'deep-note'));
        });
      } else if (paper.guide) {
        appendGuide(sheet, paper.guide.blocks, paper);
      } else {
        sheet.append(node('p', '这篇文献尚未录入图文导读。', 'empty-state'));
      }
    }

    paint();

    panel.scrollTop = 0;
  } catch {
    panel.replaceChildren(node('p', '读取失败，请关闭后重试。'));
  }
}

let evidenceIndex;
let evidenceRequest;

function search(resetPage = true) {
  state.query = $('query').value;
  if (resetPage) state.page = 1;
  render();
  if (state.query.trim() && !evidenceIndex && !evidenceRequest) {
    $('matchCount').textContent += ' · 正在读取精读索引';
    evidenceRequest = request('./data/evidence.json')
      .then(response => response.json())
      .then(index => { evidenceIndex = index; render(); })
      .catch(() => { if (state.query.trim()) $('matchCount').textContent += ' · 精读索引暂不可用'; })
      .finally(() => { evidenceRequest = null; });
  }
}

$('searchForm').addEventListener('submit', event => { event.preventDefault(); search(); });
$('pageJump').addEventListener('submit', event => {
  event.preventDefault();
  goToPage($('pageNumber').valueAsNumber);
});
let searchTimer;
$('query').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(search, 140); });
['year', 'chapter', 'sort'].forEach(id => $(id).addEventListener('change', () => search()));
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => view(b.dataset.view)));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => $(b.dataset.close).close()));
$('reset').addEventListener('click', () => {
  ['query', 'year', 'chapter'].forEach(id => $(id).value = '');
  $('sort').value = 'guides';
  search();
});
async function start() {
  try {
    const data = await (await request('./data/catalog.json')).json();
    state.papers = data.records.map(p => ({ ...p,
      searchText: [p.id,p.title,p.titleZh,p.authors,p.journal,p.doi,p.subtitle,p.year].filter(Boolean).join(' ').toLowerCase(),
    }));
    for (const year of [...new Set(state.papers.map(p => p.year).filter(Boolean))].sort((a,b) => b-a)) $('year').add(new Option(year,year));
    if (state.papers.some(p => !p.year)) $('year').add(new Option('年份未核', 'unknown'));
    for (const parent of ['1.2', '1.3']) {
      const group = node('optgroup');
      group.label = chapterLabel(parent) + '细项';
      for (const code of Object.keys(CHAPTER_SECTIONS).filter(code => code.startsWith(parent + '.'))) {
        group.append(new Option(chapterLabel(code), code));
      }
      $('chapter').append(group);
    }
    const stats = [[state.papers.length,'文献题录'], [state.papers.filter(p => p.deep).length,'详细精读'], [state.papers.filter(p => p.pdfUrl).length,'可直接阅读 PDF']];
    $('stats').replaceChildren(...stats.map(([count, caption]) => {
      const box = node('div');
      box.append(node('dt',count.toLocaleString('zh-CN')),node('dd',caption));
      return box;
    }));
    $('provenance').textContent = '阅览版更新于 ' + data.snapshot + '。可直读的文献提供 PDF 入口。';
    render();
    const paper = new URLSearchParams(location.search).get('paper');
    if (state.papers.some(item => item.id === paper)) void read(paper);
  } catch { $('matchCount').textContent = '馆藏读取失败，请刷新页面重试。'; }
}

start();

let pdfDialog;

function pdfLink(paper, classes, page) {
  if (!paper.pdfUrl.startsWith('./fulltext/')) {
    return link('查看期刊 PDF', paper.pdfUrl, classes);
  }
  const viewer = new URL('./pdf-viewer/web/viewer.html', document.baseURI);
  viewer.searchParams.set('file', new URL(paper.pdfUrl, document.baseURI).href);
  if (page) viewer.hash = 'page=' + page;
  const entry = link(page ? '预览原 PDF 第 ' + page + ' 页' : '在线预览 PDF', viewer.href, classes);
  entry.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPdfPreview(paper.title, viewer.href);
  });
  return entry;
}

function openPdfPreview(title, viewerUrl) {
  if (!pdfDialog) {
    pdfDialog = node('dialog', null, 'pdf-dialog');
    pdfDialog.setAttribute('aria-labelledby', 'pdfPreviewTitle');
    const header = node('header', null, 'dialog-top');
    const heading = node('h2');
    heading.id = 'pdfPreviewTitle';
    const actions = node('div', null, 'pdf-dialog-actions');
    actions.append(
      link('在新标签页阅读', './', 'pdf-window'),
      button('×', () => pdfDialog.close(), 'close'),
    );
    actions.querySelector('button').setAttribute('aria-label', '关闭 PDF 预览');
    header.append(heading, actions);
    const viewer = node('div', null, 'pdf-viewer-frame');
    pdfDialog.append(header, viewer);
    pdfDialog.addEventListener('close', () => viewer.replaceChildren());
    document.body.append(pdfDialog);
  }
  pdfDialog.querySelector('h2').textContent = title || '原文 PDF';
  pdfDialog.querySelector('.pdf-window').href = viewerUrl;
  const frame = node('iframe');
  frame.title = '原文 PDF 阅读器';
  frame.src = viewerUrl;
  pdfDialog.querySelector('.pdf-viewer-frame').replaceChildren(frame);
  if (!pdfDialog.open) pdfDialog.showModal();
}
