// Safe localStorage wrapper
function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

// App State
let currentLang = readStore('thien_game_lang', 'vi');
if (currentLang !== 'vi' && currentLang !== 'en') currentLang = 'vi';

let activeFilter = 'all';
let searchQuery = '';
let activeArticleId = null;
let formMode = 'suggest'; // 'suggest' | 'subscribe'
let bookmarks = readStore('thien_game_bookmarks', []);
let likedIds = readStore('thien_game_likes', []);
let likeCounts = {};
ARTICLES.forEach(a => {
  likeCounts[a.id] = a.likes + (likedIds.includes(a.id) ? 1 : 0);
});

// DOM refs
const articlesGrid = document.getElementById('articlesGrid');
const emptyState = document.getElementById('emptyState');
const visibleCountLabel = document.getElementById('visibleCountLabel');
const bookmarkCountBadge = document.getElementById('bookmarkCountBadge');
const searchBarStrip = document.getElementById('searchBarStrip');
const searchInput = document.getElementById('searchInput');

const homeView = document.getElementById('homeView');
const articlePageView = document.getElementById('articlePageView');
const artTitleTimer = { id: null };

const bookmarksModal = document.getElementById('bookmarksModal');
const bookmarksList = document.getElementById('bookmarksList');

const formModal = document.getElementById('formModal');
const modalForm = document.getElementById('modalForm');
const toast = document.getElementById('toast');
const toastText = document.getElementById('toastText');

function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || I18N.vi[key] || key;
}

let toastTimer = null;
function showToast(msg) {
  toastText.textContent = msg;
  toast.classList.remove('opacity-0', 'translate-y-3');
  toast.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-3');
    toast.classList.remove('opacity-100', 'translate-y-0');
  }, 2800);
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLang;
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key));
  });

  const portraitImg = document.getElementById('aboutPortraitImg');
  if (portraitImg) portraitImg.setAttribute('alt', t('portraitAlt'));
  const pcImg = document.getElementById('pcSetupImg');
  if (pcImg) pcImg.setAttribute('alt', t('specsAlt'));
  

  document.querySelectorAll('[data-lang-btn]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-lang-btn') === currentLang);
  });
}

function setLanguage(lang, notify = true) {
  if (lang !== 'vi' && lang !== 'en') return;
  currentLang = lang;
  writeStore('thien_game_lang', lang);
  applyStaticTranslations();
  renderArticles();
  if (!bookmarksModal.classList.contains('hidden')) renderBookmarksDrawer();
  if (!articlePageView.classList.contains('hidden') && activeArticleId) renderArticlePage(activeArticleId, false);
  if (!formModal.classList.contains('hidden')) updateFormModalCopy();
  if (typeof updateCtaTypewriterLang === 'function') updateCtaTypewriterLang();
  if (notify) showToast(t('toastLangChanged'));
}

function updateBookmarkBadge() {
  bookmarkCountBadge.textContent = String(bookmarks.length);
}

function getFilteredArticles() {
  const q = searchQuery.trim().toLowerCase();
  return ARTICLES.filter(art => {
    const localized = art[currentLang];
    const catLabel = CATEGORY_MAP[art.categoryKey][currentLang];
    const matchCat = activeFilter === 'all' || art.categoryKey === activeFilter;
    const matchQ = !q ||
      localized.title.toLowerCase().includes(q) ||
      localized.subtitle.toLowerCase().includes(q) ||
      art.game.toLowerCase().includes(q) ||
      catLabel.toLowerCase().includes(q);
    return matchCat && matchQ;
  });
}

function renderArticles() {
  const list = getFilteredArticles();
  visibleCountLabel.textContent = `${list.length} ${t('countSuffix')}`;

  if (list.length === 0) {
    articlesGrid.innerHTML = '';
    emptyState.classList.remove('hidden');
    return;
  }

  emptyState.classList.add('hidden');
  const isUnfiltered = activeFilter === 'all' && !searchQuery.trim();

  articlesGrid.innerHTML = list.map(art => {
    const colClass = isUnfiltered ? art.spanClass : 'md:col-span-6';
    const isSaved = bookmarks.includes(art.id);
    const loc = art[currentLang];
    const catLabel = CATEGORY_MAP[art.categoryKey][currentLang];
    const fitClass = art.fitMode === 'contain' ? 'object-contain object-center' : 'object-cover object-top';

    return `
      <article
        data-article-id="${art.id}"
        class="article-card reveal ${colClass} p-4 md:p-5 border-b hairline md:odd:border-r flex flex-col group bg-canvas hover:bg-surface/50 transition-colors"
      >
        <div class="overflow-hidden bg-surface w-full h-[250px] sm:h-[300px] md:h-[340px] lg:h-[400px]">
          <img
            src="${art.image}"
            alt="${loc.title}"
            class="w-full h-full ${fitClass} block"
          />
        </div>

        <div class="flex items-baseline justify-between gap-4 mt-3">
          <div class="min-w-0">
            <div class="flex items-baseline gap-2.5">
              <span class="text-[10px] tracking-[0.12em] text-dim tabular-nums shrink-0">${art.index}</span>
              <h3 class="font-display font-normal text-[23px] sm:text-[26px] leading-[1.15] text-ink truncate sm:whitespace-normal">
                ${loc.title}
              </h3>
            </div>
          </div>

          <div class="flex items-center gap-2 text-[11px] text-muted shrink-0 pb-0.5">
            ${isSaved ? `<span class="text-ink" title="${t('savedBtn')}">●</span>` : ''}
            <span class="hidden sm:inline">${catLabel}</span>
            <span class="card-arrow text-ink/80">→</span>
          </div>
        </div>
      </article>
    `;
  }).join('');

  articlesGrid.querySelectorAll('[data-article-id]').forEach((card, idx) => {
    card.style.transitionDelay = `${(idx % 2) * 0.09}s`;
    card.addEventListener('click', () => openArticle(card.getAttribute('data-article-id')));
  });
  if (typeof observeReveals === 'function') observeReveals();
}


function runSingleTypewriter(el, text, timerRef, speed = 46) {
  if (!el) return;
  if (timerRef.id) clearTimeout(timerRef.id);
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = text;
    return;
  }
  el.innerHTML = '';
  const cursor = document.createElement('span');
  cursor.className = 'type-cursor';
  el.appendChild(cursor);
  let i = 0;
  function step() {
    if (i < text.length) {
      el.insertBefore(document.createTextNode(text.charAt(i)), cursor);
      i += 1;
      timerRef.id = setTimeout(step, speed);
    } else {
      timerRef.id = setTimeout(() => cursor.classList.add('done'), 800);
    }
  }
  step();
}

function renderArticlePage(id, scrollTop = true) {
  const idx = ARTICLES.findIndex(a => a.id === id);
  if (idx === -1) return;
  activeArticleId = id;
  const art = ARTICLES[idx];
  const loc = art[currentLang];
  const nextArt = ARTICLES[(idx + 1) % ARTICLES.length];
  const nextLoc = nextArt[currentLang];
  const catLabel = CATEGORY_MAP[art.categoryKey][currentLang];
  const nextCatLabel = CATEGORY_MAP[nextArt.categoryKey][currentLang];

  // Switch views with smooth fade-up animation
  homeView.classList.add('hidden');
  articlePageView.classList.remove('hidden');
  articlePageView.classList.remove('page-enter');
  void articlePageView.offsetWidth;
  articlePageView.classList.add('page-enter');

  // Hero metadata & typewriter title
  document.getElementById('artHeroCat').textContent = `/${catLabel}`;
  document.getElementById('artHeroPlatform').textContent = art.platform;
  document.getElementById('artHeroYear').textContent = `/${art.year}`;
  document.getElementById('artHeroNo').textContent = `NO. ${art.index}`;
  runSingleTypewriter(document.getElementById('artPageTitle'), loc.title, artTitleTimer, 48);

  // Hero cover image (matches native ratio when heroFit='contain' so zero black bars)
  const heroImg = document.getElementById('artHeroImg');
  const heroFrame = heroImg.parentElement;
  if (art.heroFit === 'contain' || art.fitMode === 'contain') {
    heroFrame.className = 'article-hero-frame overflow-hidden bg-surface w-full';
    heroImg.className = 'article-hero-img w-full h-auto block';
  } else {
    heroFrame.className = 'article-hero-frame overflow-hidden bg-surface aspect-[16/9] max-h-[680px] w-full';
    heroImg.className = 'article-hero-img w-full h-full object-cover object-top block';
  }
  heroImg.src = art.heroImage || art.image;
  heroImg.alt = loc.title;

  // 4-column specs strip
  document.getElementById('artMetaGame').textContent = art.game;
  document.getElementById('artMetaPlatform').textContent = art.platform;
  document.getElementById('artMetaYear').textContent = art.year;
  document.getElementById('artMetaScore').textContent = `${art.score} / 10`;

  // Split brief & essay prose (supports rich structured sections + highlights)
  const briefEl = document.getElementById('artBriefText');
  if (loc.highlights && loc.highlights.length) {
    briefEl.innerHTML = `
      <p class="text-[13px] leading-[1.75] text-muted">${loc.subtitle}</p>
      <div class="mt-6 pt-5 border-t hairline space-y-4">
        ${loc.highlights.map(h => `
          <div class="flex items-baseline justify-between gap-4 border-b hairline pb-2.5 last:border-b-0 last:pb-0">
            <span class="font-display text-[19px] leading-none text-ink tabular-nums">${h.value}</span>
            <span class="text-[9px] tracking-[0.14em] uppercase text-dim text-right">${h.label}</span>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    briefEl.textContent = loc.subtitle;
  }
  document.getElementById('artReadTime').textContent = `${loc.date} · ${loc.readTime}`;

  const leadEl = document.getElementById('artLeadPara');
  const essayContainer = leadEl.nextElementSibling;
  if (loc.sections && loc.sections.length) {
    leadEl.innerHTML = loc.leadHtml || '';
    leadEl.className = 'font-display font-light text-[19px] sm:text-[22px] leading-[1.55] text-ink/95 pb-7 mb-7 border-b hairline';
    essayContainer.className = 'space-y-9 max-w-[64ch]';
    essayContainer.innerHTML = loc.sections.map((sec) => `
      <div>
        <div class="flex items-baseline gap-2.5 mb-3">
          <span class="text-[9px] tracking-[0.16em] text-dim tabular-nums">${sec.no}</span>
          <h3 class="font-display italic font-normal text-[21px] sm:text-[24px] leading-[1.25] text-ink">${sec.heading}</h3>
        </div>
        <div class="space-y-3.5">
          ${sec.paragraphs.map(p => `<p class="text-[13.5px] sm:text-[14px] leading-[1.85] text-ink/80">${p}</p>`).join('')}
        </div>
      </div>
    `).join('') + (loc.quote ? `
      <div class="pt-2">
        <div class="border-l hairline-strong pl-5 py-1.5">
          <blockquote class="font-display italic text-[19px] sm:text-[22px] leading-[1.5] text-ink/95">${loc.quote}</blockquote>
        </div>
      </div>
    ` : '');
  } else {
    leadEl.className = 'font-display font-light text-[26px] sm:text-[32px] leading-[1.3] text-ink mb-10';
    essayContainer.className = 'space-y-8 max-w-2xl';
    const cleanParas = loc.paragraphs.filter(p => !p.trim().startsWith('<blockquote'));
    const quoteRaw = loc.paragraphs.find(p => p.trim().startsWith('<blockquote')) || '';
    const quoteClean = quoteRaw.replace(/<\/?blockquote>/g, '');
    leadEl.textContent = cleanParas[0] || '';
    essayContainer.innerHTML = `
      <div>
        <h3 class="font-display italic text-[22px] text-ink mb-2.5" data-i18n="artSection1Label">${t('artSection1Label')}</h3>
        <p id="artBodyPara1" class="text-[14px] leading-[1.85] text-ink/80">${cleanParas[1] || ''}</p>
      </div>
      ${quoteClean ? `
        <div id="artQuoteWrap" class="border-l hairline-strong pl-5 py-1">
          <blockquote id="artQuoteText" class="font-display italic text-[24px] sm:text-[28px] leading-[1.35] text-ink/95">${quoteClean}</blockquote>
        </div>
      ` : ''}
      <div>
        <h3 class="font-display italic text-[22px] text-ink mb-2.5" data-i18n="artSection2Label">${t('artSection2Label')}</h3>
        <p id="artBodyPara2" class="text-[14px] leading-[1.85] text-ink/80">${cleanParas[2] || ''}</p>
      </div>
    `;
  }

  // 3-Column figure gallery (Hero + 3 Figs = 4 images ready to customize)
  const galleryItems = art.gallery || [
    { src: art.image, caption: `FIG. 1 — ${loc.title.toUpperCase()}` },
    { src: art.image, caption: `FIG. 2 — ${art.platform.toUpperCase()}` },
    { src: art.image, caption: `FIG. 3 — ${art.year}` }
  ];
  const figFit = art.gallery
    ? 'object-cover object-center'
    : (art.fitMode === 'contain' ? 'object-contain object-center' : 'object-cover object-top');
  document.getElementById('artGalleryGrid').innerHTML = galleryItems.map((item) => {
    const cap = currentLang === 'en' ? (item.captionEn || item.caption) : (item.captionVi || item.caption);
    return `
      <figure class="fig-card group">
        <div class="overflow-hidden bg-surface aspect-square mb-3 border hairline">
          <img src="${item.src}" alt="${cap}" class="w-full h-full ${figFit} block" />
        </div>
        <figcaption class="text-[9px] tracking-[0.14em] uppercase text-dim tabular-nums">${cap}</figcaption>
      </figure>
    `;
  }).join('');

  // Next Essay Split Banner
  document.getElementById('nextEssayMeta').textContent = `${nextArt.index} · ${nextCatLabel} · ${nextArt.year}`;
  document.getElementById('nextEssayTitle').textContent = nextLoc.title;
  document.getElementById('nextEssaySub').textContent = nextLoc.subtitle;
  const nextImg = document.getElementById('nextEssayImg');
  const nextFit = nextArt.fitMode === 'contain' ? 'object-contain object-center' : 'object-cover object-top';
  nextImg.className = `w-full h-full ${nextFit} block`;
  nextImg.src = nextArt.image;
  nextImg.alt = nextLoc.title;
  document.getElementById('nextEssayCard').onclick = () => openArticle(nextArt.id);

  syncModalButtons();
  requestAnimationFrame(() => observeTouchFocus());

  // Re-trigger CTA typewriter smoothly when viewing a new article page
  ctaTypedOnce = false;
  if (ctaObserverRef) ctaObserverRef.observe(ctaHeading);

  if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openArticle(id) {
  try {
    history.pushState({ articleId: id }, '', `#/bai-viet/${id}`);
  } catch {
    // Ignore history restrictions in sandboxed preview
  }
  renderArticlePage(id, true);
}

function closeArticlePage(scrollTarget) {
  if (articlePageView.classList.contains('hidden')) return;
  articlePageView.classList.add('hidden');
  homeView.classList.remove('hidden');
  homeView.classList.remove('page-enter');
  void homeView.offsetWidth;
  homeView.classList.add('page-enter');
  activeArticleId = null;
  try {
    history.pushState({}, '', '#top');
  } catch {
    // Ignore
  }
  if (scrollTarget) {
    setTimeout(() => {
      const el = document.getElementById(scrollTarget);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  requestAnimationFrame(() => observeReveals());
}

function syncModalButtons() {
  if (!activeArticleId) return;
  const isLiked = likedIds.includes(activeArticleId);
  const isSaved = bookmarks.includes(activeArticleId);

  const likeBtn = document.getElementById('artLikeBtn');
  const likeIcon = document.getElementById('artLikeIcon');
  document.getElementById('artLikeCount').textContent = String(likeCounts[activeArticleId] || 0);
  likeIcon.setAttribute('fill', isLiked ? 'currentColor' : 'none');
  likeBtn.classList.toggle('text-ink', isLiked);
  likeBtn.classList.toggle('border-lineStrong', isLiked);

  const bmBtn = document.getElementById('artBookmarkBtn');
  const bmIcon = document.getElementById('artBookmarkIcon');
  bmIcon.setAttribute('fill', isSaved ? 'currentColor' : 'none');
  document.getElementById('artBookmarkText').textContent = isSaved ? t('savedBtn') : t('saveBtn');
  bmBtn.classList.toggle('text-ink', isSaved);
  bmBtn.classList.toggle('border-lineStrong', isSaved);
}



function renderBookmarksDrawer() {
  if (bookmarks.length === 0) {
    bookmarksList.innerHTML = `
      <div class="py-16 text-center">
        <p class="font-display italic text-2xl text-ink mb-2">${t('bookmarksEmptyTitle')}</p>
        <p class="text-[12px] text-muted">${t('bookmarksEmptyDesc')}</p>
      </div>
    `;
    return;
  }

  bookmarksList.innerHTML = bookmarks.map(id => {
    const art = ARTICLES.find(a => a.id === id);
    if (!art) return '';
    const loc = art[currentLang];
    const catLabel = CATEGORY_MAP[art.categoryKey][currentLang];
    return `
      <div class="border hairline p-4 flex items-start gap-3.5 bg-surface/50">
        <img src="${art.image}" alt="${loc.title}" class="w-20 h-16 object-cover border hairline shrink-0" />
        <div class="min-w-0 flex-1">
          <div class="text-[10px] tracking-[0.1em] uppercase text-dim mb-1">${catLabel} · ${loc.readTime}</div>
          <button type="button" data-open-bm="${art.id}" class="font-display text-[20px] leading-tight text-ink hover:underline text-left block mb-2">
            ${loc.title}
          </button>
          <button type="button" data-remove-bm="${art.id}" class="text-[11px] text-muted hover:text-ink">
            ${t('removeBookmark')}
          </button>
        </div>
      </div>
    `;
  }).join('');

  bookmarksList.querySelectorAll('[data-open-bm]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeBookmarksModal();
      openArticle(btn.getAttribute('data-open-bm'));
    });
  });

  bookmarksList.querySelectorAll('[data-remove-bm]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-remove-bm');
      bookmarks = bookmarks.filter(x => x !== id);
      writeStore('thien_game_bookmarks', bookmarks);
      updateBookmarkBadge();
      renderBookmarksDrawer();
      renderArticles();
      showToast(t('toastRemovedBm'));
    });
  });
}

function openBookmarksModal() {
  renderBookmarksDrawer();
  bookmarksModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeBookmarksModal() {
  bookmarksModal.classList.add('hidden');
  document.body.style.overflow = '';
}

function updateFormModalCopy() {
  const fieldName = document.getElementById('fieldNameWrap');
  const fieldMsg = document.getElementById('fieldMessageWrap');

  if (formMode === 'subscribe') {
    document.getElementById('formModalLabel').textContent = t('formSubLabel');
    document.getElementById('formModalTitle').textContent = t('formSubTitle');
    document.getElementById('formModalDesc').textContent = t('formSubDesc');
    document.getElementById('formSubmitBtn').textContent = t('formSubBtn');
    fieldName.classList.add('hidden');
    fieldMsg.classList.add('hidden');
  } else {
    document.getElementById('formModalLabel').textContent = t('formSugLabel');
    document.getElementById('formModalTitle').textContent = t('formSugTitle');
    document.getElementById('formModalDesc').textContent = t('formSugDesc');
    document.getElementById('formSubmitBtn').textContent = t('formSugBtn');
    fieldName.classList.remove('hidden');
    fieldMsg.classList.remove('hidden');
  }
}

function openFormModal(mode) {
  formMode = mode;
  modalForm.reset();
  updateFormModalCopy();
  formModal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeFormModal() {
  formModal.classList.add('hidden');
  document.body.style.overflow = '';
}

function copyEmail(email) {
  const target = email || 'contact@thienalone.id.vn';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(target).then(() => {
      showToast(t('toastCopiedPrefix') + target);
    }).catch(() => fallbackCopy(target));
  } else {
    fallbackCopy(target);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(t('toastCopiedPrefix') + text);
  } catch {
    showToast(text);
  }
  document.body.removeChild(ta);
}

function setFilter(filter) {
  activeFilter = filter;
  document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.classList.toggle('active', tab.getAttribute('data-filter') === filter);
  });
  renderArticles();
}

// Event bindings
document.querySelectorAll('[data-lang-btn]').forEach(btn => {
  btn.addEventListener('click', () => {
    const lang = btn.getAttribute('data-lang-btn');
    if (lang !== currentLang) setLanguage(lang, true);
  });
});

document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => setFilter(tab.getAttribute('data-filter')));
});

document.querySelectorAll('[data-quick-filter]').forEach(btn => {
  btn.addEventListener('click', () => {
    setFilter(btn.getAttribute('data-quick-filter'));
    if (!articlePageView.classList.contains('hidden')) { closeArticlePage('bai-viet'); } else { document.getElementById('bai-viet').scrollIntoView({ behavior: 'smooth' }); }
  });
});

document.getElementById('openSearchBtn').addEventListener('click', () => {
  searchBarStrip.classList.toggle('hidden');
  if (!searchBarStrip.classList.contains('hidden')) {
    searchInput.focus();
  }
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderArticles();
});

document.getElementById('clearSearchBtn').addEventListener('click', () => {
  searchQuery = '';
  searchInput.value = '';
  renderArticles();
});

document.getElementById('resetFiltersBtn').addEventListener('click', () => {
  searchQuery = '';
  searchInput.value = '';
  setFilter('all');
});

// Like & Bookmark inside modal
document.getElementById('artLikeBtn').addEventListener('click', () => {
  if (!activeArticleId) return;
  if (likedIds.includes(activeArticleId)) {
    likedIds = likedIds.filter(id => id !== activeArticleId);
    likeCounts[activeArticleId] -= 1;
  } else {
    likedIds.push(activeArticleId);
    likeCounts[activeArticleId] += 1;
    showToast(t('toastLiked'));
  }
  writeStore('thien_game_likes', likedIds);
  syncModalButtons();
});

document.getElementById('artBookmarkBtn').addEventListener('click', () => {
  if (!activeArticleId) return;
  if (bookmarks.includes(activeArticleId)) {
    bookmarks = bookmarks.filter(id => id !== activeArticleId);
    showToast(t('toastUnsaved'));
  } else {
    bookmarks.push(activeArticleId);
    showToast(t('toastSaved'));
  }
  writeStore('thien_game_bookmarks', bookmarks);
  updateBookmarkBadge();
  syncModalButtons();
  renderArticles();
});

// Article page back & navigation handlers
document.getElementById('artBackBtn').addEventListener('click', () => closeArticlePage('bai-viet'));
document.getElementById('artAllEssaysBtn').addEventListener('click', () => closeArticlePage('bai-viet'));
document.querySelectorAll('a[href^="#"]').forEach(link => {
  link.addEventListener('click', (e) => {
    const targetId = link.getAttribute('href').slice(1);
    if (!articlePageView.classList.contains('hidden')) {
      e.preventDefault();
      closeArticlePage(targetId === 'top' ? null : targetId);
    }
  });
});
window.addEventListener('popstate', () => {
  const m = (window.location.hash || '').match(/^#\/bai-viet\/(art-\d+)$/);
  if (m) {
    renderArticlePage(m[1], true);
  } else {
    closeArticlePage(null);
  }
});

document.getElementById('openBookmarksBtn').addEventListener('click', openBookmarksModal);
document.getElementById('footerBookmarksBtn').addEventListener('click', openBookmarksModal);
document.getElementById('closeBookmarksBtn').addEventListener('click', closeBookmarksModal);
bookmarksModal.addEventListener('click', (e) => { if (e.target === bookmarksModal) closeBookmarksModal(); });


document.getElementById('openSubscribeBtn').addEventListener('click', () => openFormModal('subscribe'));
document.getElementById('mobileSubscribeBtn').addEventListener('click', () => {
  document.getElementById('mobileMenu').classList.add('hidden');
  openFormModal('subscribe');
});
document.getElementById('footerSubscribeBtn').addEventListener('click', () => openFormModal('subscribe'));
document.getElementById('openSuggestBtn').addEventListener('click', () => openFormModal('suggest'));
document.getElementById('closeFormModalBtn').addEventListener('click', closeFormModal);
formModal.addEventListener('click', (e) => { if (e.target === formModal) closeFormModal(); });

document.getElementById('footerCopyEmailBtn').addEventListener('click', () => copyEmail('contact@thienalone.id.vn'));
document.getElementById('footerCopyPhoneBtn').addEventListener('click', () => copyEmail('0335789474'));

modalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  closeFormModal();
  showToast(formMode === 'subscribe' ? t('toastSubscribed') : t('toastSuggested'));
});

// Mobile menu toggle
document.getElementById('mobileMenuBtn').addEventListener('click', () => {
  document.getElementById('mobileMenu').classList.toggle('hidden');
});
document.querySelectorAll('#mobileMenu a').forEach(link => {
  link.addEventListener('click', () => {
    document.getElementById('mobileMenu').classList.add('hidden');
  });
});


// Keyboard Escape closes any open modal
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeBookmarksModal();
    closeFormModal();
  }
});

document.documentElement.classList.add('anim-ready');

// ==================== APPEAR SCROLL REVEAL ====================
const revealObserver = ('IntersectionObserver' in window)
  ? new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.01, rootMargin: '0px 0px 40px 0px' })
  : null;


// Touch / mobile scroll-focus: blooms B&W -> color + italic serif as items enter center viewport
const isTouchDevice =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(hover: none), (pointer: coarse)').matches;

const touchFocusObserver = isTouchDevice && 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-focus');
        } else {
          entry.target.classList.remove('in-focus');
        }
      });
    }, {
      rootMargin: '-22% 0px -22% 0px',
      threshold: 0.25
    })
  : null;

function observeTouchFocus() {
  if (!touchFocusObserver) return;
  const targets = document.querySelectorAll(
    '.article-card, .bw-hover, .portrait-reveal-frame, .fig-card, .article-hero-frame, .next-article-card'
  );
  targets.forEach(el => touchFocusObserver.observe(el));
}

function observeReveals() {
  observeTouchFocus();
  const els = document.querySelectorAll('.reveal:not(.is-visible)');
  if (!revealObserver) {
    els.forEach(el => el.classList.add('is-visible'));
    return;
  }
  els.forEach(el => revealObserver.observe(el));
}

// ==================== REUSABLE TYPEWRITER EFFECT ====================
function runTypewriter(headingEl, line1El, line2El, key1, key2, timerRef, speed = 44) {
  if (!headingEl || !line1El || !line2El) return;
  if (timerRef.id) clearTimeout(timerRef.id);

  const line1 = t(key1);
  const line2 = t(key2);
  headingEl.setAttribute('aria-label', `${line1} ${line2}`);

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    line1El.textContent = line1;
    line2El.textContent = line2;
    return;
  }

  line1El.innerHTML = '';
  line2El.innerHTML = '';
  const cursor = document.createElement('span');
  cursor.className = 'type-cursor';
  line1El.appendChild(cursor);

  let i = 0;
  let j = 0;

  function step() {
    if (i < line1.length) {
      line1El.insertBefore(document.createTextNode(line1.charAt(i)), cursor);
      i += 1;
      timerRef.id = setTimeout(step, speed);
    } else if (j < line2.length) {
      if (j === 0) line2El.appendChild(cursor);
      line2El.insertBefore(document.createTextNode(line2.charAt(j)), cursor);
      j += 1;
      timerRef.id = setTimeout(step, speed + 8);
    } else {
      timerRef.id = setTimeout(() => cursor.classList.add('done'), 900);
    }
  }

  step();
}

const heroHeading = document.getElementById('heroTypeHeading');
const heroLine1El = document.getElementById('heroTypeLine1');
const heroLine2El = document.getElementById('heroTypeLine2');
const heroTimer = { id: null };

const ctaHeading = document.getElementById('ctaTypeHeading');
const ctaLine1El = document.getElementById('ctaTypeLine1');
const ctaLine2El = document.getElementById('ctaTypeLine2');
const ctaTimer = { id: null };
let ctaTypedOnce = false;
let ctaObserverRef = null;

function runHeroTypewriter() {
  runTypewriter(heroHeading, heroLine1El, heroLine2El, 'heroTitle1', 'heroTitle2', heroTimer, 58);
}

function runCtaTypewriter() {
  runTypewriter(ctaHeading, ctaLine1El, ctaLine2El, 'ctaLine1', 'ctaLine2', ctaTimer, 42);
}

function updateCtaTypewriterLang() {
  runHeroTypewriter();
  if (ctaTypedOnce) {
    runCtaTypewriter();
  }
}

if (ctaHeading && 'IntersectionObserver' in window) {
  ctaObserverRef = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !ctaTypedOnce) {
        ctaTypedOnce = true;
        runCtaTypewriter();
        obs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.2 });
  ctaObserverRef.observe(ctaHeading);
} else if (ctaHeading) {
  ctaTypedOnce = true;
  runCtaTypewriter();
}

// Initialize
applyStaticTranslations();
updateBookmarkBadge();
renderArticles();
requestAnimationFrame(() => {
  observeReveals();
  runHeroTypewriter();
});
