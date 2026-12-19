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
const gamesPageView = document.getElementById('gamesPageView');
const storyPageView = document.getElementById('storyPageView');
const storyDetailView = document.getElementById('storyDetailView');
const donatePageView = document.getElementById('donatePageView');
const donateTitleTimer = { id: null };
let activeStoryId = null;
const storyTitleTimer = { id: null };
let activeGamesFilter = 'all';
let returnToGames = false;
const gamesTitleTimer = { id: null };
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
  const floatCount = document.getElementById('floatBookmarkCount');
  if (floatCount) floatCount.textContent = String(bookmarks.length);
  syncFloatSaveBtn();
}

function syncFloatSaveBtn() {
  const btn = document.getElementById('floatSaveBtn');
  const icon = document.getElementById('floatSaveIcon');
  if (!btn || !icon) return;
  const inArticle = Boolean(activeArticleId && articlePageView && !articlePageView.classList.contains('hidden'));
  const isSaved = inArticle && bookmarks.includes(activeArticleId);
  btn.classList.toggle('is-saved', isSaved);
  icon.setAttribute('fill', isSaved ? 'currentColor' : 'none');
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
    const matchHome = (activeFilter !== 'all' || q) ? true : !art.hideOnHome;
    return matchHome && matchCat && matchQ;
  });
}

function updateAboutArticleCounter() {
  const el = document.getElementById('aboutStatArticlesCount');
  if (el && Array.isArray(ARTICLES)) {
    el.textContent = String(ARTICLES.length).padStart(2, '0');
  }
}
function renderArticles() {
  updateAboutArticleCounter();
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
        <div class="gif-hover-wrap overflow-hidden bg-surface w-full h-[250px] sm:h-[300px] md:h-[340px] lg:h-[400px]">
          <img
            src="${art.image}"
            alt="${loc.title}"
            class="w-full h-full ${fitClass} block"
          />
          ${art.hoverVideo ? `<video src="${art.hoverVideo}" muted loop playsinline preload="metadata" aria-hidden="true" class="gif-hover-layer ${fitClass} block"></video>` : (art.hoverGif ? `<img src="${art.hoverGif}" alt="" aria-hidden="true" class="gif-hover-layer ${fitClass} block" />` : '')}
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
  requestAnimationFrame(() => { observeTouchFocus(); bindHoverVideos(); });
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
  if (typeof syncArticleMusic === 'function') syncArticleMusic(art);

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
  const figAspect = art.galleryAspect || 'aspect-square';
  document.getElementById('artGalleryGrid').innerHTML = galleryItems.map((item) => {
    const cap = currentLang === 'en' ? (item.captionEn || item.caption) : (item.captionVi || item.caption);
    const itemFit = item.fit === 'contain' ? 'object-contain object-center' : figFit;
    const bgStyle = item.bg ? ` style="background:${item.bg}"` : '';
    return `
      <figure class="fig-card group">
        <div class="overflow-hidden bg-surface ${figAspect} mb-3 border hairline"${bgStyle}>
          <img src="${item.src}" alt="${cap}" class="w-full h-full ${itemFit} block" />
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
  requestAnimationFrame(() => { observeTouchFocus(); bindHoverVideos(); });

  // Re-trigger CTA typewriter smoothly when viewing a new article page
  ctaTypedOnce = false;
  if (ctaObserverRef) ctaObserverRef.observe(ctaHeading);

  if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderGamesPage() {
  const grid = document.getElementById('gamesPageGrid');
  const countEl = document.getElementById('gamesCountMeta');
  if (!grid) return;

  const list = activeGamesFilter === 'all'
    ? ARTICLES
    : ARTICLES.filter(a => (a.mode || 'online') === activeGamesFilter);

  if (countEl) {
    const padded = String(list.length).padStart(2, '0');
    countEl.textContent = `${padded} ${t('gamesCountSuffix')}`;
  }

  if (!list.length) {
    grid.className = 'py-14 text-center';
    grid.innerHTML = `
      <p class="font-display italic text-[24px] text-ink/90">${t('gamesEmptyTitle')}</p>
      <p class="text-[12px] text-muted mt-2">${t('gamesEmptyDesc')}</p>
    `;
  } else {
    grid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10 md:gap-x-8 md:gap-y-12';
    grid.innerHTML = list.map((art) => {
      const loc = art[currentLang];
      const modeTag = (art.mode || 'online') === 'offline' ? 'OFFLINE' : 'ONLINE';
      const fitClass = art.fitMode === 'contain' ? 'object-contain object-center' : 'object-cover object-center';
      return `
        <article
          data-game-id="${art.id}"
          class="article-card flex flex-col group cursor-pointer"
        >
          <div class="gif-hover-wrap overflow-hidden bg-surface w-full aspect-[16/10] border hairline">
            <img src="${art.image}" alt="${loc.title}" class="w-full h-full ${fitClass} block" />
            ${art.hoverVideo ? `<video src="${art.hoverVideo}" muted loop playsinline preload="metadata" aria-hidden="true" class="gif-hover-layer ${fitClass} block"></video>` : (art.hoverGif ? `<img src="${art.hoverGif}" alt="" aria-hidden="true" class="gif-hover-layer ${fitClass} block" />` : '')}
          </div>
          <div class="flex items-center justify-between gap-2 mt-3 text-[10px] tracking-[0.14em] uppercase text-dim tabular-nums">
            <span>${art.index} · ${art.year}</span>
            <span>${modeTag}</span>
          </div>
          <div class="flex items-baseline justify-between gap-3 mt-1.5 pb-3 border-b hairline">
            <h3 class="font-display font-normal text-[22px] sm:text-[21px] md:text-[22px] leading-[1.2] text-ink min-w-0">${loc.title}</h3>
            <span class="card-arrow text-[13px] text-ink shrink-0">→</span>
          </div>
        </article>
      `;
    }).join('');
  }

  grid.querySelectorAll('[data-game-id]').forEach(card => {
    card.addEventListener('click', () => {
      returnToGames = true;
      openArticle(card.getAttribute('data-game-id'));
    });
  });


  requestAnimationFrame(() => { observeTouchFocus(); bindHoverVideos(); });
}

function renderStoryDetail(id, scrollTop = true) {
  const idx = STORIES.findIndex(s => s.id === id);
  const story = STORIES[idx >= 0 ? idx : 0];
  const nextStory = STORIES[(idx + 1) % STORIES.length];
  activeArticleId = null;
  if (typeof syncFloatSaveBtn === 'function') syncFloatSaveBtn();
  activeStoryId = story.id;
  const loc = story[currentLang];
  const nextLoc = nextStory[currentLang];

  if (homeView) homeView.classList.add('hidden');
  if (gamesPageView) gamesPageView.classList.add('hidden');
  if (articlePageView) articlePageView.classList.add('hidden');
  if (storyPageView) storyPageView.classList.add('hidden');
  if (donatePageView) donatePageView.classList.add('hidden');
  if (storyDetailView) {
    storyDetailView.classList.remove('hidden');
    storyDetailView.classList.remove('page-enter');
    void storyDetailView.offsetWidth;
    storyDetailView.classList.add('page-enter');
  }

  document.getElementById('storyDetEyebrow').textContent = `NOTE ${story.no} — ${loc.topic.toUpperCase()} · ${loc.readTime.toUpperCase()}`;
  document.getElementById('storyDetTitle').textContent = loc.title;
  document.getElementById('storyDetTopic').textContent = loc.topic;
  document.getElementById('storyDetRead').textContent = loc.readTime;
  document.getElementById('storyDetDate').textContent = loc.date;

  const bodyEl = document.getElementById('storyDetBody');
  bodyEl.innerHTML = loc.blocks.map(b => {
    if (b.type === 'h') {
      return `<h2 class="font-display font-normal text-[28px] sm:text-[32px] leading-[1.2] text-ink pt-6">${b.text}</h2>`;
    }
    if (b.type === 'ul') {
      return `<ul class="space-y-2.5 pl-5 list-disc marker:text-dim text-[15px] leading-[1.8] text-ink/85">${b.items.map(it => `<li>${it}</li>`).join('')}</ul>`;
    }
    if (b.type === 'quote') {
      return `<div class="border-l hairline-strong pl-5 py-1.5 my-7"><blockquote class="font-display italic text-[22px] sm:text-[25px] leading-[1.48] text-ink/95">${b.text}</blockquote></div>`;
    }
    return `<p class="text-[15px] sm:text-[15.5px] leading-[1.82] text-ink/88">${b.text}</p>`;
  }).join('');

  document.getElementById('storyDetNextTitle').textContent = nextLoc.title;
  document.getElementById('storyDetNextBtn').onclick = () => openStoryDetail(nextStory.id);
  const count = String(STORIES.length).padStart(2, '0');
  document.getElementById('storyDetAllText').textContent = `${t('storyAllCountPrefix')} ${count} ${t('storyAllCountSuffix')}`;
  document.getElementById('storyDetAllBtn').onclick = () => openStoryPage();

  if (scrollTop) window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openStoryDetail(id) {
  if (typeof stopArticleMusic === 'function') stopArticleMusic();
  try {
    history.pushState({ storyId: id }, '', `#/story/${id}`);
  } catch {
    // Ignore history restrictions in sandbox
  }
  renderStoryDetail(id, true);
}

function openStoryPage() {
  if (typeof stopArticleMusic === 'function') stopArticleMusic();
  if (storyDetailView) storyDetailView.classList.add('hidden');
  activeStoryId = null;
  if (homeView) homeView.classList.add('hidden');
  if (gamesPageView) gamesPageView.classList.add('hidden');
  if (articlePageView) articlePageView.classList.add('hidden');
  if (donatePageView) donatePageView.classList.add('hidden');
  activeArticleId = null;
  if (typeof syncFloatSaveBtn === 'function') syncFloatSaveBtn();
  if (storyPageView) {
    storyPageView.classList.remove('hidden');
    storyPageView.classList.remove('page-enter');
    void storyPageView.offsetWidth;
    storyPageView.classList.add('page-enter');
  }
  try {
    history.pushState({ view: 'story' }, '', '#/story');
  } catch {
    // Ignore history restrictions in sandbox
  }
  const h = document.getElementById('storyPageHeading');
  if (h && typeof runTypewriter === 'function') {
    runTypewriter(
      h,
      document.getElementById('storyTypeLine1'),
      document.getElementById('storyTypeLine2'),
      'storyHeroTitle1',
      'storyHeroTitle2',
      storyTitleTimer,
      54
    );
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  requestAnimationFrame(() => { observeTouchFocus(); bindHoverVideos(); });
}

function closeStoryPage() {
  if (!storyPageView || storyPageView.classList.contains('hidden')) return;
  storyPageView.classList.add('hidden');
  homeView.classList.remove('hidden');
  homeView.classList.remove('page-enter');
  void homeView.offsetWidth;
  homeView.classList.add('page-enter');
  try {
    history.pushState({}, '', '#top');
  } catch {
    // Ignore
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  requestAnimationFrame(() => observeReveals());
}

function openGamesPage() {
  if (typeof stopArticleMusic === 'function') stopArticleMusic();
  if (storyDetailView) storyDetailView.classList.add('hidden');
  activeStoryId = null;
  if (storyPageView) storyPageView.classList.add('hidden');
  if (homeView) homeView.classList.add('hidden');
  if (articlePageView) articlePageView.classList.add('hidden');
  if (donatePageView) donatePageView.classList.add('hidden');
  activeArticleId = null;
  if (typeof syncFloatSaveBtn === 'function') syncFloatSaveBtn();
  if (gamesPageView) {
    gamesPageView.classList.remove('hidden');
    gamesPageView.classList.remove('page-enter');
    void gamesPageView.offsetWidth;
    gamesPageView.classList.add('page-enter');
  }
  try {
    history.pushState({ view: 'games' }, '', '#/games');
  } catch {
    // Ignore history restrictions in sandbox
  }
  renderGamesPage();
  const h = document.getElementById('gamesPageHeading');
  if (h && typeof runTypewriter === 'function') {
    runTypewriter(
      h,
      document.getElementById('gamesTypeLine1'),
      document.getElementById('gamesTypeLine2'),
      'gamesHeroTitle1',
      'gamesHeroTitle2',
      gamesTitleTimer,
      54
    );
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeGamesPage() {
  if (!gamesPageView || gamesPageView.classList.contains('hidden')) return;
  gamesPageView.classList.add('hidden');
  homeView.classList.remove('hidden');
  homeView.classList.remove('page-enter');
  void homeView.offsetWidth;
  homeView.classList.add('page-enter');
  try {
    history.pushState({}, '', '#top');
  } catch {
    // Ignore
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  requestAnimationFrame(() => observeReveals());
}

function openDonatePage() {
  if (typeof stopArticleMusic === 'function') stopArticleMusic();
  if (storyDetailView) storyDetailView.classList.add('hidden');
  activeStoryId = null;
  if (storyPageView) storyPageView.classList.add('hidden');
  if (gamesPageView) gamesPageView.classList.add('hidden');
  if (homeView) homeView.classList.add('hidden');
  if (articlePageView) articlePageView.classList.add('hidden');
  activeArticleId = null;
  if (typeof syncFloatSaveBtn === 'function') syncFloatSaveBtn();
  if (donatePageView) {
    donatePageView.classList.remove('hidden');
    donatePageView.classList.remove('page-enter');
    void donatePageView.offsetWidth;
    donatePageView.classList.add('page-enter');
  }
  try {
    history.pushState({ view: 'donate' }, '', '#/donate');
  } catch {
    // Ignore history restrictions in sandbox
  }
  const h = document.getElementById('donatePageHeading');
  if (h && typeof runTypewriter === 'function') {
    runTypewriter(
      h,
      document.getElementById('donateTypeLine1'),
      document.getElementById('donateTypeLine2'),
      'donateHeroTitle1',
      'donateHeroTitle2',
      donateTitleTimer,
      54
    );
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeDonatePage() {
  if (!donatePageView || donatePageView.classList.contains('hidden')) return;
  donatePageView.classList.add('hidden');
  homeView.classList.remove('hidden');
  homeView.classList.remove('page-enter');
  void homeView.offsetWidth;
  homeView.classList.add('page-enter');
  try {
    history.pushState({}, '', '#top');
  } catch {
    // Ignore
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  requestAnimationFrame(() => observeReveals());
}

function openArticle(id) {
  if (storyDetailView) storyDetailView.classList.add('hidden');
  activeStoryId = null;
  if (storyPageView) storyPageView.classList.add('hidden');
  if (gamesPageView) gamesPageView.classList.add('hidden');
  if (donatePageView) donatePageView.classList.add('hidden');
  try {
    history.pushState({ articleId: id }, '', `#/bai-viet/${id}`);
  } catch {
    // Ignore history restrictions in sandboxed preview
  }
  renderArticlePage(id, true);
}

function closeArticlePage(scrollTarget) {
  if (articlePageView.classList.contains('hidden')) return;
  if (typeof stopArticleMusic === 'function') stopArticleMusic();
  articlePageView.classList.add('hidden');
  if (returnToGames && !scrollTarget) {
    returnToGames = false;
    openGamesPage();
    return;
  }
  returnToGames = false;
  homeView.classList.remove('hidden');
  homeView.classList.remove('page-enter');
  void homeView.offsetWidth;
  homeView.classList.add('page-enter');
  activeArticleId = null;
  if (typeof syncFloatSaveBtn === 'function') syncFloatSaveBtn();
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
  syncFloatSaveBtn();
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

// Single-spotlight scroll focus on mobile: strictly ONE card lights up in color at a time
let touchFocusRaf = null;
function applySingleSpotlight(selector, focalRatio = 0.48) {
  const nodes = Array.from(document.querySelectorAll(selector));
  if (!nodes.length) return;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const focalY = vh * focalRatio;
  let best = null;
  let bestDist = Infinity;

  nodes.forEach(el => {
    const rect = el.getBoundingClientRect();
    // Skip hidden/off-screen elements
    if (rect.width === 0 || rect.height === 0 || rect.bottom < 80 || rect.top > vh - 80) {
      el.classList.remove('in-focus');
      const vid = el.querySelector('video.gif-hover-layer');
      if (vid) vid.pause();
      return;
    }
    const center = rect.top + rect.height / 2;
    const dist = Math.abs(center - focalY);
    if (dist < bestDist) {
      bestDist = dist;
      best = el;
    }
  });

  nodes.forEach(el => {
    const vid = el.querySelector('video.gif-hover-layer');
    if (el === best && bestDist < vh * 0.42) {
      el.classList.add('in-focus');
      if (vid) vid.play().catch(() => {});
    } else {
      el.classList.remove('in-focus');
      if (vid) vid.pause();
    }
  });
}

function updateSingleTouchFocus() {
  if (!isTouchDevice) return;
  const homeVisible = homeView && !homeView.classList.contains('hidden');
  if (storyPageView && !storyPageView.classList.contains('hidden')) {
    applySingleSpotlight('#storyPageView .article-card', 0.48);
  } else if (gamesPageView && !gamesPageView.classList.contains('hidden')) {
    applySingleSpotlight('#gamesPageGrid .article-card', 0.48);
  } else if (homeVisible) {
    applySingleSpotlight('.article-card', 0.48);
    applySingleSpotlight('.bw-hover', 0.5);
  } else {
    applySingleSpotlight('.article-hero-frame, .fig-card, .next-article-card', 0.48);
  }
}

function observeTouchFocus() {
  if (!isTouchDevice) return;
  if (touchFocusRaf) cancelAnimationFrame(touchFocusRaf);
  touchFocusRaf = requestAnimationFrame(updateSingleTouchFocus);
}

if (isTouchDevice) {
  window.addEventListener('scroll', observeTouchFocus, { passive: true });
  window.addEventListener('resize', observeTouchFocus, { passive: true });
}

// Tap / click to toggle dual-layer About portrait (monochrome <-> cinematic studio photo)
document.querySelectorAll('.portrait-reveal-frame').forEach(frame => {
  frame.setAttribute('role', 'button');
  frame.setAttribute('tabindex', '0');
  frame.setAttribute('aria-label', 'Chạm để đổi ảnh chân dung');
  const togglePortrait = () => frame.classList.toggle('is-flipped');
  frame.addEventListener('click', togglePortrait);
  frame.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      togglePortrait();
    }
  });
});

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

// Wire Games archive navigation & filters
document.querySelectorAll('[data-open-games]').forEach(el => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const mm = document.getElementById('mobileMenu');
    if (mm) mm.classList.add('hidden');
    openGamesPage();
  });
});

// Wire Donate page navigation
document.querySelectorAll('[data-open-donate]').forEach(el => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const mm = document.getElementById('mobileMenu');
    if (mm) mm.classList.add('hidden');
    openDonatePage();
  });
});
const donateBackBtn = document.getElementById('donateBackHomeBtn');
if (donateBackBtn) donateBackBtn.addEventListener('click', closeDonatePage);
const donateCopyEmailBtn = document.getElementById('donateCopyEmailBtn');
if (donateCopyEmailBtn) donateCopyEmailBtn.addEventListener('click', () => copyEmail('contact@thienalone.id.vn'));

// Wire Story page navigation
document.querySelectorAll('[data-open-story]').forEach(el => {
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const mm = document.getElementById('mobileMenu');
    if (mm) mm.classList.add('hidden');
    openStoryPage();
  });
});
const storyBackBtn = document.getElementById('storyBackHomeBtn');
if (storyBackBtn) storyBackBtn.addEventListener('click', closeStoryPage);

document.querySelectorAll('[data-open-story-detail]').forEach(card => {
  card.addEventListener('click', (e) => {
    if (e.target.closest('.portrait-reveal-frame')) return;
    openStoryDetail(card.getAttribute('data-open-story-detail'));
  });
});

const gamesBackBtn = document.getElementById('gamesBackHomeBtn');
if (gamesBackBtn) gamesBackBtn.addEventListener('click', closeGamesPage);

document.querySelectorAll('.games-filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    activeGamesFilter = tab.getAttribute('data-games-filter') || 'all';
    document.querySelectorAll('.games-filter-tab').forEach(tb => {
      tb.classList.toggle('active', tb === tab);
    });
    renderGamesPage();
  });
});

// Close Games or Article page when clicking brand logo / home anchor links
document.querySelectorAll('a[href="#top"], a[href="#cau-hinh"], a[href="#gioi-thieu"]').forEach(link => {
  link.addEventListener('click', () => {
    returnToGames = false;
    if (gamesPageView && !gamesPageView.classList.contains('hidden')) {
      gamesPageView.classList.add('hidden');
      homeView.classList.remove('hidden');
    }
    if (storyPageView && !storyPageView.classList.contains('hidden')) {
      storyPageView.classList.add('hidden');
      homeView.classList.remove('hidden');
    }
    if (storyDetailView && !storyDetailView.classList.contains('hidden')) {
      storyDetailView.classList.add('hidden');
      homeView.classList.remove('hidden');
    }
    if (donatePageView && !donatePageView.classList.contains('hidden')) {
      donatePageView.classList.add('hidden');
      homeView.classList.remove('hidden');
    }
  });
});

// Keep Games page synced on language switch
const origApplyStaticTranslations = applyStaticTranslations;
applyStaticTranslations = function() {
  origApplyStaticTranslations();
  if (gamesPageView && !gamesPageView.classList.contains('hidden')) {
    renderGamesPage();
  }
  if (storyDetailView && !storyDetailView.classList.contains('hidden') && activeStoryId) {
    renderStoryDetail(activeStoryId, false);
  }
  if (storyPageView && !storyPageView.classList.contains('hidden')) {
    const sl1 = document.getElementById('storyTypeLine1');
    const sl2 = document.getElementById('storyTypeLine2');
    const sh = document.getElementById('storyPageHeading');
    if (sl1) sl1.textContent = t('storyHeroTitle1');
    if (sl2) sl2.textContent = t('storyHeroTitle2');
    if (sh) sh.setAttribute('aria-label', `${t('storyHeroTitle1')} ${t('storyHeroTitle2')}`);
  }
  if (gamesPageView && !gamesPageView.classList.contains('hidden')) {
    const gl1 = document.getElementById('gamesTypeLine1');
    const gl2 = document.getElementById('gamesTypeLine2');
    if (gl1) gl1.textContent = t('gamesHeroTitle1');
    if (gl2) gl2.textContent = t('gamesHeroTitle2');
  }
  if (donatePageView && !donatePageView.classList.contains('hidden')) {
    const dl1 = document.getElementById('donateTypeLine1');
    const dl2 = document.getElementById('donateTypeLine2');
    if (dl1) dl1.textContent = t('donateHeroTitle1');
    if (dl2) dl2.textContent = t('donateHeroTitle2');
  }
};

// Floating bottom-right Save / Bookmarks button (left of VI | EN)
const floatSaveBtn = document.getElementById('floatSaveBtn');
if (floatSaveBtn) {
  floatSaveBtn.addEventListener('click', () => {
    const inArticle = Boolean(activeArticleId && articlePageView && !articlePageView.classList.contains('hidden'));
    if (inArticle) {
      const idx = bookmarks.indexOf(activeArticleId);
      if (idx >= 0) {
        bookmarks.splice(idx, 1);
        showToast(t('toastRemovedBm'));
      } else {
        bookmarks.push(activeArticleId);
        showToast(t('toastSaved'));
      }
      writeStore('thien_game_bookmarks', bookmarks);
      updateBookmarkBadge();
      syncModalButtons();
      renderArticles();
    } else {
      openBookmarksModal();
    }
  });
}

// Initialize
applyStaticTranslations();
updateBookmarkBadge();
renderArticles();
requestAnimationFrame(() => {
  observeReveals();
  runHeroTypewriter();
});

// Article soundtrack + floating sticky right-side mini player controller
let activeMusicArtId = null;
let isSeekingMusic = false;

function formatMusicTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateMusicTimeline() {
  const audio = document.getElementById('artMusicAudio');
  const seek = document.getElementById('musicSeekBar');
  const curEl = document.getElementById('musicTimeCur');
  const durEl = document.getElementById('musicTimeDur');
  if (!audio || !seek) return;
  const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
  const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  if (durEl) durEl.textContent = formatMusicTime(dur);
  if (!isSeekingMusic) {
    if (curEl) curEl.textContent = formatMusicTime(cur);
    const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    seek.value = pct;
    seek.style.setProperty('--seek-pct', `${pct}%`);
  }
}

function setMusicUiState(isPlaying) {
  const btn = document.getElementById('artMusicBtn');
  const iconPlay = document.getElementById('artMusicIconPlay');
  const iconPause = document.getElementById('artMusicIconPause');
  const lbl = document.getElementById('artMusicLabel');
  const eq = document.getElementById('artMusicEq');
  const fPlay = document.getElementById('floatMusicPlayIcon');
  const fPause = document.getElementById('floatMusicPauseIcon');
  const fEq = document.getElementById('floatMusicEq');
  if (btn) {
    btn.classList.toggle('is-playing', isPlaying);
    btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
  }
  if (iconPlay) iconPlay.classList.toggle('hidden', isPlaying);
  if (iconPause) iconPause.classList.toggle('hidden', !isPlaying);
  if (eq) eq.classList.toggle('hidden', !isPlaying);
  if (lbl) lbl.textContent = isPlaying ? t('musicPauseBtn') : t('musicPlayBtn');
  if (fPlay) fPlay.classList.toggle('hidden', isPlaying);
  if (fPause) fPause.classList.toggle('hidden', !isPlaying);
  if (fEq) fEq.style.opacity = isPlaying ? '1' : '0.35';
}

function showFloatingMusicBar(art) {
  const bar = document.getElementById('floatingMusicBar');
  const titleEl = document.getElementById('floatMusicTitle');
  if (!bar) return;
  if (art && titleEl) {
    const loc = art[currentLang] || art.vi;
    titleEl.textContent = loc ? loc.title : art.game;
  }
  bar.classList.remove('hidden');
}

function hideFloatingMusicBar() {
  const bar = document.getElementById('floatingMusicBar');
  if (bar) bar.classList.add('hidden');
}

function stopArticleMusic() {
  const audio = document.getElementById('artMusicAudio');
  if (audio) {
    audio.pause();
    audio.currentTime = 0;
  }
  activeMusicArtId = null;
  setMusicUiState(false);
  updateMusicTimeline();
  hideFloatingMusicBar();
}

function syncArticleMusic(art) {
  const audio = document.getElementById('artMusicAudio');
  if (activeMusicArtId !== (art && art.id)) {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute('src');
      if (art && art.musicUrl) {
        audio.src = art.musicUrl;
        audio.load();
      }
    }
    activeMusicArtId = art ? art.id : null;
    setMusicUiState(false);
    updateMusicTimeline();
    hideFloatingMusicBar();
  }
}

function toggleActiveArticleMusic() {
  const art = ARTICLES.find(a => a.id === activeArticleId);
  const audio = document.getElementById('artMusicAudio');
  if (!art || !art.musicUrl || !audio) {
    showToast(t('musicMissingToast'));
    return;
  }
  if (audio.paused) {
    audio.play().then(() => {
      setMusicUiState(true);
      showFloatingMusicBar(art);
      updateMusicTimeline();
    }).catch(() => showToast(t('musicMissingToast')));
  } else {
    audio.pause();
    setMusicUiState(false);
  }
}

function seekBySeconds(delta) {
  const audio = document.getElementById('artMusicAudio');
  if (!audio || !Number.isFinite(audio.duration)) return;
  audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + delta));
  updateMusicTimeline();
}

const artMusicBtn = document.getElementById('artMusicBtn');
if (artMusicBtn) artMusicBtn.addEventListener('click', toggleActiveArticleMusic);

const musicFloatToggleBtn = document.getElementById('musicFloatToggleBtn');
if (musicFloatToggleBtn) musicFloatToggleBtn.addEventListener('click', toggleActiveArticleMusic);

const musicRewindBtn = document.getElementById('musicRewindBtn');
if (musicRewindBtn) musicRewindBtn.addEventListener('click', () => seekBySeconds(-5));

const musicForwardBtn = document.getElementById('musicForwardBtn');
if (musicForwardBtn) musicForwardBtn.addEventListener('click', () => seekBySeconds(5));

const musicCloseBtn = document.getElementById('musicCloseBtn');
if (musicCloseBtn) musicCloseBtn.addEventListener('click', stopArticleMusic);

const artMusicAudio = document.getElementById('artMusicAudio');
if (artMusicAudio) {
  artMusicAudio.addEventListener('loadedmetadata', updateMusicTimeline);
  artMusicAudio.addEventListener('timeupdate', updateMusicTimeline);
}

const musicSeekBar = document.getElementById('musicSeekBar');
if (musicSeekBar) {
  musicSeekBar.addEventListener('input', () => {
    isSeekingMusic = true;
    const pct = parseFloat(musicSeekBar.value) || 0;
    musicSeekBar.style.setProperty('--seek-pct', `${pct}%`);
    const audio = document.getElementById('artMusicAudio');
    const curEl = document.getElementById('musicTimeCur');
    if (audio && Number.isFinite(audio.duration) && curEl) {
      curEl.textContent = formatMusicTime((pct / 100) * audio.duration);
    }
  });
  musicSeekBar.addEventListener('change', () => {
    const audio = document.getElementById('artMusicAudio');
    const pct = parseFloat(musicSeekBar.value) || 0;
    if (audio && Number.isFinite(audio.duration)) {
      audio.currentTime = (pct / 100) * audio.duration;
    }
    isSeekingMusic = false;
    updateMusicTimeline();
  });
}

// Minimize / Expand floating music controller
const musicMinimizeBtn = document.getElementById('musicMinimizeBtn');
function setMusicMinimized(min) {
  const bar = document.getElementById('floatingMusicBar');
  const minIcon = document.getElementById('musicMinIcon');
  const expIcon = document.getElementById('musicExpIcon');
  if (!bar) return;
  bar.classList.toggle('is-minimized', min);
  if (minIcon) minIcon.classList.toggle('hidden', min);
  if (expIcon) expIcon.classList.toggle('hidden', !min);
  if (musicMinimizeBtn) musicMinimizeBtn.setAttribute('title', min ? 'Mở rộng' : 'Thu nhỏ');
}
if (musicMinimizeBtn) {
  musicMinimizeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const bar = document.getElementById('floatingMusicBar');
    if (bar) setMusicMinimized(!bar.classList.contains('is-minimized'));
  });
}

// Drag floating music bar anywhere on screen (mouse & touch via Pointer Events)
(function enableMusicBarDrag() {
  const bar = document.getElementById('floatingMusicBar');
  const handle = document.getElementById('floatMusicDragHandle');
  if (!bar || !handle) return;
  let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    dragging = true;
    const rect = bar.getBoundingClientRect();
    bar.style.left = `${rect.left}px`;
    bar.style.top = `${rect.top}px`;
    bar.style.right = 'auto';
    bar.style.bottom = 'auto';
    bar.style.marginLeft = '0';
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    try { handle.setPointerCapture(e.pointerId); } catch {}
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const maxLeft = Math.max(8, window.innerWidth - bar.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - bar.offsetHeight - 8);
    const nextLeft = Math.min(maxLeft, Math.max(8, origLeft + dx));
    const nextTop = Math.min(maxTop, Math.max(8, origTop + dy));
    bar.style.left = `${nextLeft}px`;
    bar.style.top = `${nextTop}px`;
  });

  const stopDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try { handle.releasePointerCapture(e.pointerId); } catch {}
  };
  handle.addEventListener('pointerup', stopDrag);
  handle.addEventListener('pointercancel', stopDrag);
})();

// Top-left diagonal corner resize (shrink / expand width smoothly, anchored to right edge)
(function enableMusicBarResize() {
  const bar = document.getElementById('floatingMusicBar');
  const grip = document.getElementById('musicResizeHandle');
  if (!bar || !grip) return;
  let resizing = false, startX = 0, startW = 0, rightEdge = 0, hasManualLeft = false;

  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    resizing = true;
    const rect = bar.getBoundingClientRect();
    startX = e.clientX;
    startW = rect.width;
    rightEdge = rect.right;
    hasManualLeft = Boolean(bar.style.left && bar.style.left !== 'auto');
    try { grip.setPointerCapture(e.pointerId); } catch {}
  });

  grip.addEventListener('pointermove', (e) => {
    if (!resizing) return;
    const dx = e.clientX - startX;
    const maxW = Math.min(400, window.innerWidth - 20);
    const nextW = Math.min(maxW, Math.max(190, startW - dx));
    bar.style.width = `${nextW}px`;
    bar.style.maxWidth = `${maxW}px`;
    if (hasManualLeft) {
      const nextLeft = Math.max(8, rightEdge - nextW);
      bar.style.left = `${nextLeft}px`;
    }
  });

  const stopResize = (e) => {
    if (!resizing) return;
    resizing = false;
    try { grip.releasePointerCapture(e.pointerId); } catch {}
  };
  grip.addEventListener('pointerup', stopResize);
  grip.addEventListener('pointercancel', stopResize);
})();

// Hover-to-play silent looping HD video (crisp replacement for heavy GIF)
function bindHoverVideos(scope) {
  (scope || document).querySelectorAll('.article-card').forEach(card => {
    const vid = card.querySelector('video.gif-hover-layer');
    if (!vid || card.dataset.vidBound) return;
    card.dataset.vidBound = '1';
    vid.addEventListener('error', () => {
      vid.style.display = 'none';
    });
    card.addEventListener('mouseenter', () => {
      vid.play().catch(() => {});
    });
    card.addEventListener('mouseleave', () => {
      vid.pause();
    });
  });
}

