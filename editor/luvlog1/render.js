// ==========================================
// render.js
// 화면 출력(미리보기 HTML 생성) 및 에디터 UI 조작 전용
// ==========================================

// 타자 입력 디바운싱
let renderTimer = null;
let syncTimer = null;

function debounceUpdateOutput(skipPreviewUpdate = false) {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
        if (typeof updateOutput === 'function') updateOutput(skipPreviewUpdate);
    }, 300);
}

function debounceSyncPreviewToBlocks() {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
        if (typeof syncPreviewToBlocks === 'function') syncPreviewToBlocks();
    }, 300);
}

function extractVideoId(url) {
    if (!url) return '';
    let match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
    return match ? match[1] : url.trim();
}

// =========================================================================
// 다크모드 토글 + 배경색 커스텀
// #DARKMODE_BG_LOGIC
// =========================================================================

const DEFAULT_BG_LIGHT = '#FFFFFF';
const DEFAULT_BG_DARK = '#121212';
let bgColorUserEdited = false;
let lastBgToggleVersion = null;

function applyBgToggleDefault() {
    lastBgToggleVersion = outputVersion;
    const toggleEl = document.getElementById('customBgToggle');
    if (!toggleEl) return;
    toggleEl.checked = (outputVersion === 1);
}

function syncBgToggleDefaultByVersion() {
    if (lastBgToggleVersion === outputVersion) return;
    applyBgToggleDefault();
}

function looksLikeVersionControl(node) {
    for (let i = 0; node && node.nodeType === 1 && i < 4; i++, node = node.parentElement) {
        const attrs =
            (node.getAttribute('onclick') || '') + ' ' +
            (node.getAttribute('onchange') || '') + ' ' +
            (node.id || '') + ' ' +
            (typeof node.className === 'string' ? node.className : '');

        if (/version/i.test(attrs)) return true;
        if (node.tagName === 'BUTTON' && /^\s*(V|v|버전\s*)\s*[12]\s*$/.test(node.textContent || '')) return true;
    }
    return false;
}

function initBgToggleVersionWatcher() {
    const onVersionUiEvent = function(e) {
        if (!looksLikeVersionControl(e.target)) return;
        setTimeout(function() {
            applyBgToggleDefault();
            if (typeof updateOutput === 'function') updateOutput();
        }, 50);
    };

    document.addEventListener('click', onVersionUiEvent, true);
    document.addEventListener('change', onVersionUiEvent, true);

    setInterval(function() {
        if (typeof outputVersion === 'undefined') return;
        if (outputVersion !== lastBgToggleVersion) {
            applyBgToggleDefault();
            if (typeof updateOutput === 'function') updateOutput();
        }
    }, 200);
}

// =========================================================================
// 여백 설정 + 불러오기 시 값 보존
// #LAYOUT_PADDING_LOGIC
// =========================================================================

const layoutPad = {
    1: { x: 17, top: 5, bottom: 5 },
    2: { x: 0 }
};

function parsePaddingShorthand(str) {
    if (!str) return null;
    const tokens = str.trim().split(/\s+/);
    if (tokens.length < 1 || tokens.length > 4) return null;
    if (!tokens.every(t => /^-?[\d.]+(px)?$/i.test(t))) return null;

    const n = tokens.map(t => parseFloat(t));
    if (n.some(v => isNaN(v))) return null;

    let t, r, b, l;
    if (n.length === 1) {
        t = r = b = l = n[0];
    } else if (n.length === 2) {
        t = b = n[0];
        r = l = n[1];
    } else if (n.length === 3) {
        t = n[0];
        r = l = n[1];
        b = n[2];
    } else {
        t = n[0];
        r = n[1];
        b = n[2];
        l = n[3];
    }
    return { top: t, right: r, bottom: b, left: l };
}

function parsePxValue(str) {
    if (!str) return null;
    const m = String(str).trim().match(/^(-?[\d.]+)(px)?$/i);
    if (!m) return null;
    const v = parseFloat(m[1]);
    return isNaN(v) ? null : v;
}

function onLayoutPadInput(key, el) {
    if (!el || el.value === '') return;
    const v = parseFloat(el.value);
    if (isNaN(v) || v < 0) return;

    if (key === 'x') {
        layoutPad[outputVersion === 2 ? 2 : 1].x = v;
    } else {
        layoutPad[1][key] = v;
    }

    if (typeof updateOutput === 'function') updateOutput();
}

function refreshLayoutPadUI() {
    const isV2 = outputVersion === 2;
    const map = {
        layoutPadX: isV2 ? layoutPad[2].x : layoutPad[1].x,
        layoutPadTop: layoutPad[1].top,
        layoutPadBottom: layoutPad[1].bottom
    };

    Object.keys(map).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        if (document.activeElement !== el) el.value = map[id];

        if (id !== 'layoutPadX') {
            el.disabled = isV2;
            el.style.opacity = isV2 ? '0.4' : '1';
        }
    });

    const label = document.getElementById('layoutPadVerLabel');
    if (label) label.innerText = isV2 ? 'V2' : 'V1';
}

function initLayoutPadUI() {
    if (document.getElementById('layoutPadPanel')) return;

    const codeEl = document.getElementById('finalHtmlCode');
    if (!codeEl || !codeEl.parentNode) return;

    const inputStyle = "width: 52px; font-size: 11px; padding: 3px 4px; border: 1px solid var(--border, #ccc); border-radius: 4px; background: var(--input-bg, #fff); color: var(--text-main, #333); text-align: center;";
    const panel = document.createElement('div');

    panel.id = 'layoutPadPanel';
    panel.style.cssText = "display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: 100%; flex-basis: 100%; margin-bottom: 6px; font-size: 11px; color: var(--text-muted, #888);";
    panel.innerHTML = `
        <span style="font-weight: bold;">여백 설정 (<span id="layoutPadVerLabel">V1</span>)</span>
        <label>좌우 <input type="number" min="0" id="layoutPadX" style="${inputStyle}"> px</label>
        <label>위 <input type="number" min="0" id="layoutPadTop" style="${inputStyle}"> px</label>
        <label>아래 <input type="number" min="0" id="layoutPadBottom" style="${inputStyle}"> px</label>
        <span style="font-size: 10px;">(위/아래는 V1 전용)</span>
    `;

    codeEl.parentNode.insertBefore(panel, codeEl);

    document.getElementById('layoutPadX').addEventListener('input', function() {
        onLayoutPadInput('x', this);
    });
    document.getElementById('layoutPadTop').addEventListener('input', function() {
        onLayoutPadInput('top', this);
    });
    document.getElementById('layoutPadBottom').addEventListener('input', function() {
        onLayoutPadInput('bottom', this);
    });

    refreshLayoutPadUI();
}

function toggleDarkMode() {
    isDarkMode = !isDarkMode;
    document.body.classList.toggle('dark-mode', isDarkMode);
    document.getElementById('darkModeBtn').innerText = isDarkMode ? '☀️ 라이트 모드' : '🌙 다크 모드';

    if (isDarkMode) {
        let elJavier = document.getElementById('javierTextColor');
        let elJavierP = document.getElementById('javierTextColorPicker');
        let elNarr = document.getElementById('narrColor');
        let elNarrP = document.getElementById('narrColorPicker');

        if (elJavier) elJavier.value = '#ffb07c';
        if (elJavierP) elJavierP.value = '#ffb07c';
        if (elNarr) elNarr.value = '#A0A0B4';
        if (elNarrP) elNarrP.value = '#A0A0B4';
    } else {
        let elJavier = document.getElementById('javierTextColor');
        let elJavierP = document.getElementById('javierTextColorPicker');
        let elNarr = document.getElementById('narrColor');
        let elNarrP = document.getElementById('narrColorPicker');

        if (elJavier) elJavier.value = '#ffb07c';
        if (elJavierP) elJavierP.value = '#ffb07c';
        if (elNarr) elNarr.value = '#48484A';
        if (elNarrP) elNarrP.value = '#48484A';
    }

    if (!bgColorUserEdited) {
        const bgColorEl = document.getElementById('customBgColor');
        const bgColorPickerEl = document.getElementById('customBgColorPicker');
        const defaultBg = isDarkMode ? DEFAULT_BG_DARK : DEFAULT_BG_LIGHT;

        if (bgColorEl) bgColorEl.value = defaultBg;
        if (bgColorPickerEl) bgColorPickerEl.value = defaultBg;
    }

    if (typeof updateOutput === 'function') updateOutput();
}

function toggleCustomBg() {
    if (typeof updateOutput === 'function') updateOutput();
}

// =========================================================================
// 캐릭터 프리셋
// =========================================================================

const CHARACTER_PRESETS = {
    default1: {
        javier: {
            novelColor: '#ffb07c',
            bubbleTextColor: '#d96b27',
            bubbleBgColor: '#fff0e6',
            name: 'Javier Espinoza',
            profileUrl: 'https://i.ibb.co/VYrHdHd8/IMG-6825.jpg'
        },
        ines: {
            novelColor: '#9ec5fe',
            bubbleTextColor: '#5b8ce0',
            bubbleBgColor: '#eef4ff',
            name: 'Ines Hartmann',
            profileUrl: 'https://i.ibb.co/Rkb6NzhF/IMG-0550.jpg'
        }
    },
    default2: {
        javier: {
            novelColor: '#ffb07c',
            bubbleTextColor: '#d96b27',
            bubbleBgColor: '#fff0e6',
            name: 'Javier Espinoza',
            profileUrl: 'https://i.ibb.co/VYrHdHd8/IMG-6825.jpg'
        },
        ines: {
            novelColor: '#9ec5fe',
            bubbleTextColor: '#5b8ce0',
            bubbleBgColor: '#eef4ff',
            name: 'Ines Hartmann',
            profileUrl: 'https://i.ibb.co/Rkb6NzhF/IMG-0550.jpg'
        }
    },
    daily: {
        javier: {
            novelColor: '#ffb07c',
            bubbleTextColor: '#d96b27',
            bubbleBgColor: '#fff0e6',
            name: 'Javier Espinoza',
            profileUrl: 'https://raw.githubusercontent.com/usagiarchiving/white/main/data/images/petal/npc.jpg'
        },
        ines: {
            novelColor: '#9ec5fe',
            bubbleTextColor: '#5b8ce0',
            bubbleBgColor: '#eef4ff',
            name: 'Ines Hartmann',
            profileUrl: 'https://raw.githubusercontent.com/usagiarchiving/white/main/data/images/petal/pc.jpg'
        }
    },
    preset4basic: {
        javier: {
            novelColor: '#ffb07c',
            bubbleTextColor: '#d96b27',
            bubbleBgColor: '#fff0e6',
            name: 'Javier Espinoza',
            profileUrl: 'https://i.ibb.co/j9dVQJMP/IMG-5754.jpg'
        },
        ines: {
            novelColor: '#9ec5fe',
            bubbleTextColor: '#5b8ce0',
            bubbleBgColor: '#eef4ff',
            name: 'Ines Hartmann',
            profileUrl: 'https://i.ibb.co/twf0JszX/IMG-2292.png'
        }
    },
    preset4daily: {
        javier: {
            novelColor: '#ffb07c',
            bubbleTextColor: '#d96b27',
            bubbleBgColor: '#fff0e6',
            name: 'Javier Espinoza',
            profileUrl: 'https://i.ibb.co/j9dVQJMP/IMG-5754.jpg'
        },
        ines: {
            novelColor: '#9ec5fe',
            bubbleTextColor: '#5b8ce0',
            bubbleBgColor: '#eef4ff',
            name: 'Ines Hartmann',
            profileUrl: 'https://i.ibb.co/twf0JszX/IMG-2292.png'
        }
    }
};

function togglePresetDropdown() {
    const dropdown = document.getElementById('presetDropdown');
    if (!dropdown) return;
    dropdown.style.display = (dropdown.style.display === 'none' || !dropdown.style.display) ? 'block' : 'none';
}

document.addEventListener('click', function(e) {
    const dropdown = document.getElementById('presetDropdown');
    const toggleBtn = document.getElementById('presetToggleBtn');
    if (!dropdown || !toggleBtn) return;

    if (dropdown.style.display === 'block' && !dropdown.contains(e.target) && !toggleBtn.contains(e.target)) {
        dropdown.style.display = 'none';
    }
});

function applyCharacterPreset(presetKey) {
    const preset = CHARACTER_PRESETS[presetKey];
    if (!preset) {
        if (typeof showToast === 'function') showToast('존재하지 않는 프리셋입니다.');
        return;
    }

    const javierNovel = document.getElementById('javierTextColor');
    const javierNovelP = document.getElementById('javierTextColorPicker');
    const javierBubbleText = document.getElementById('javierBubbleTextColor');
    const javierBubbleTextP = document.getElementById('javierBubbleTextColorPicker');
    const javierBg = document.getElementById('javierBgColor');
    const javierBgP = document.getElementById('javierBgColorPicker');
    const javierName = document.getElementById('javierName');
    const javierProfile = document.getElementById('javierProfileUrl');

    if (javierNovel) javierNovel.value = preset.javier.novelColor;
    if (javierNovelP) javierNovelP.value = preset.javier.novelColor;
    if (javierBubbleText) javierBubbleText.value = preset.javier.bubbleTextColor;
    if (javierBubbleTextP) javierBubbleTextP.value = preset.javier.bubbleTextColor;
    if (javierBg) javierBg.value = preset.javier.bubbleBgColor;
    if (javierBgP) javierBgP.value = preset.javier.bubbleBgColor;
    if (javierName) javierName.value = preset.javier.name;
    if (javierProfile) javierProfile.value = preset.javier.profileUrl;

    const inesNovel = document.getElementById('inesTextColor');
    const inesNovelP = document.getElementById('inesTextColorPicker');
    const inesBubbleText = document.getElementById('inesBubbleTextColor');
    const inesBubbleTextP = document.getElementById('inesBubbleTextColorPicker');
    const inesBg = document.getElementById('inesBgColor');
    const inesBgP = document.getElementById('inesBgColorPicker');
    const inesName = document.getElementById('inesName');
    const inesProfile = document.getElementById('inesProfileUrl');

    if (inesNovel) inesNovel.value = preset.ines.novelColor;
    if (inesNovelP) inesNovelP.value = preset.ines.novelColor;
    if (inesBubbleText) inesBubbleText.value = preset.ines.bubbleTextColor;
    if (inesBubbleTextP) inesBubbleTextP.value = preset.ines.bubbleTextColor;
    if (inesBg) inesBg.value = preset.ines.bubbleBgColor;
    if (inesBgP) inesBgP.value = preset.ines.bubbleBgColor;
    if (inesName) inesName.value = preset.ines.name;
    if (inesProfile) inesProfile.value = preset.ines.profileUrl;

    const dropdown = document.getElementById('presetDropdown');
    if (dropdown) dropdown.style.display = 'none';

    if (typeof updateOutput === 'function') updateOutput();
    if (typeof showToast === 'function') showToast(`캐릭터 프리셋 [${presetKey}] 적용 완료!`);
}

function scrollToPreview(index) {
    const target = document.getElementById(`preview-block-${index}`);
    const container = document.getElementById('htmlPreview');

    if (target && container) {
        const scrollPos = target.offsetTop - (container.clientHeight / 2) + (target.clientHeight / 2);
        container.scrollTo({ top: scrollPos, behavior: 'smooth' });

        if (target.dataset.focusTimeout) {
            clearTimeout(parseInt(target.dataset.focusTimeout));
        }

        const originalTransition = target.style.transition || '';
        const originalBoxShadow = target.style.boxShadow || '';

        target.style.transition = 'box-shadow 0.3s ease';
        target.style.boxShadow = '0 0 0 4px rgba(0, 122, 255, 0.3)';
        target.style.borderRadius = '8px';

        const timeoutId = setTimeout(() => {
            target.style.boxShadow = originalBoxShadow;
            setTimeout(() => {
                target.style.transition = originalTransition;
            }, 300);
        }, 1000);

        target.dataset.focusTimeout = timeoutId;
    }
}

function focusAndScrollBlock(index, preventFocus = false) {
    setTimeout(() => {
        const item = document.getElementById(`editor-block-${index}`);
        const list = document.getElementById('editorList');

        if (item && list) {
            const scrollPos = item.offsetTop - (list.clientHeight / 2) + (item.clientHeight / 2);
            list.scrollTo({ top: scrollPos, behavior: 'smooth' });
            item.style.boxShadow = '0 0 0 2px var(--primary)';
            item.style.backgroundColor = 'var(--input-bg)';

            setTimeout(() => {
                item.style.boxShadow = 'none';
                item.style.backgroundColor = 'var(--block-bg)';
            }, 800);
        }

        if (!preventFocus) {
            const ta = document.getElementById(`textarea-${index}`);
            if (ta) ta.focus();
        }
    }, 100);
}

function updateCustomCharacterPanel() {
    const list = document.getElementById('customCharacterAutoList');
    if (!list) return;

    const uniqueChars = {};
    blocks.forEach(b => {
        if (b.type === 'custom') {
            const key = (b.customName || '제3자') + '|' + (b.customTextColor || '#8e8e93');
            if (!uniqueChars[key]) {
                uniqueChars[key] = {
                    textColor: b.customTextColor || '#8e8e93',
                    bgColor: b.customBgColor || '#E2E8F0',
                    name: b.customName || '',
                    profileUrl: b.customProfileUrl || ''
                };
            }
        }
    });

    list.innerHTML = '';

    Object.keys(uniqueChars).forEach(key => {
        const safeKey = getSafeId(key);
        const charData = uniqueChars[key];
        let row = document.createElement('div');

        row.id = `auto-custom-${safeKey}`;
        row.dataset.originalKey = key;
        row.style.cssText = "display: flex; flex-direction: column; gap: 8px; padding: 12px; background: var(--block-hover); border: 1px solid var(--border); border-radius: 6px;";
        row.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="font-size: 11px; font-weight: bold; color: var(--primary);">[${escapeHtml(charData.name || '제3자')}] 일괄 설정</span>
                <button class="btn-small" style="background-color: var(--primary); color: white; border: none; font-weight: bold; padding: 4px 12px; border-radius: 4px; cursor: pointer;" onclick="applyAutoCustomColor('${safeKey}')">이 캐릭터 일괄 적용</button>
            </div>
            <div style="display: flex; gap: 8px;">
                <div style="flex: 1;">
                    <label style="font-size: 10px; color: var(--text-muted);">이름</label>
                    <input type="text" id="auto-name-${safeKey}" value="${escapeHtml(charData.name)}" placeholder="제3자" style="width: 100%; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                </div>
                <div style="flex: 2;">
                    <label style="font-size: 10px; color: var(--text-muted);">프로필 URL</label>
                    <input type="text" id="auto-profile-${safeKey}" value="${escapeHtml(charData.profileUrl)}" placeholder="https://..." style="width: 100%; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                </div>
            </div>
            <div style="display: flex; gap: 8px;">
                <div style="flex: 1; display: flex; align-items: center; gap: 4px;">
                    <input type="color" id="auto-text-picker-${safeKey}" value="${escapeHtml(charData.textColor)}" style="width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 4px; padding: 0; cursor: pointer; background: #fff; flex-shrink: 0;">
                    <input type="text" id="auto-text-text-${safeKey}" value="${escapeHtml(charData.textColor)}" placeholder="글자색" style="flex: 1; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                </div>
                <div style="flex: 1; display: flex; align-items: center; gap: 4px;">
                    <input type="color" id="auto-bg-picker-${safeKey}" value="${escapeHtml(charData.bgColor)}" style="width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 4px; padding: 0; cursor: pointer; background: #fff; flex-shrink: 0;">
                    <input type="text" id="auto-bg-text-${safeKey}" value="${escapeHtml(charData.bgColor)}" placeholder="배경색" style="flex: 1; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                </div>
            </div>
        `;

        list.appendChild(row);
        setupColorPicker(`auto-text-picker-${safeKey}`, `auto-text-text-${safeKey}`);
        setupColorPicker(`auto-bg-picker-${safeKey}`, `auto-bg-text-${safeKey}`);
    });
}

function applyAutoCustomColor(safeKey) {
    const row = document.getElementById(`auto-custom-${safeKey}`);
    const originalKey = row.dataset.originalKey;
    const newName = document.getElementById(`auto-name-${safeKey}`).value.trim();
    const newProfile = document.getElementById(`auto-profile-${safeKey}`).value.trim();
    const newTextCol = document.getElementById(`auto-text-text-${safeKey}`).value.trim();
    const newBgCol = document.getElementById(`auto-bg-text-${safeKey}`).value.trim();
    let count = 0;

    blocks.forEach(b => {
        if (b.type === 'custom') {
            const bKey = (b.customName || '제3자') + '|' + (b.customTextColor || '#8e8e93');
            if (bKey === originalKey) {
                b.customName = newName;
                b.customProfileUrl = newProfile;
                b.customTextColor = newTextCol;
                b.customBgColor = newBgCol;
                count++;
            }
        }
    });

    if (count > 0) {
        renderEditor();
        saveState();
        showToast(`총 ${count}개의 대사에 캐릭터 설정이 일괄 적용되었습니다! 🚀`);
    } else {
        showToast("해당 캐릭터를 사용하는 대사가 없습니다.");
    }
}

function applyTextStyles(text) {
    if (!text) return text;

    let hlColorEl = document.getElementById('highlightColor');
    let hlColor = hlColorEl ? hlColorEl.value : '#C4F0E9';
    let styledText = text;

    styledText = styledText.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    styledText = styledText.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em style="font-style: italic;">$1</em>');
    styledText = styledText.replace(/~~([^~]+)~~/g, '<s style="text-decoration: line-through;">$1</s>');
    styledText = styledText.replace(/\+\+([^+]+)\+\+/g, '<u style="text-decoration: underline;">$1</u>');
    styledText = styledText.replace(/==([^=]+)==/g, `<mark style="background-color: ${hlColor}; color: inherit !important; font-size: inherit !important; line-height: inherit !important; padding: 0 2px; border-radius: 2px;">$1</mark>`);
    styledText = styledText.replace(/%%([^%]+)%%/g, '<span style="border-left: 3px solid #8e8e93; padding-left: 8px; margin-left: 4px; color: #8e8e93; display: inline-block;">$1</span>');

    return styledText;
}

// =========================================================================
// [수정] 소설형 투톤 출력 / 재편집 / HTML 불러오기 공통 헬퍼
// #NOVEL_TWO_TONE_LOGIC
// =========================================================================

function isDialogueBlockType(type) {
    return ['javier', 'ines', 'mob', 'custom'].includes(type);
}

// 반각/전각 괄호가 각각 맞게 닫힌 번역 줄인지 확인.
function isNovelTranslationLine(text) {
    const value = String(text || '').trim();
    return /^\([\s\S]*\)$/.test(value) || /^（[\s\S]*）$/.test(value);
}

// 판별할 때만 HTML/마크다운 볼드 포장을 제외.
// 실제 원문 내용은 별도로 보존한다.
function novelVisibleText(html) {
    const temp = document.createElement('div');
    temp.innerHTML = String(html || '');

    let text = (temp.textContent || '').trim();
    if (/^\*\*[\s\S]*\*\*$/.test(text)) {
        text = text.slice(2, -2).trim();
    }
    return text;
}

// 새 투톤 출력과 이전 코드에서 생성한 투톤 출력 모두 인식.
function findNovelToneElements(root) {
    if (!root) return null;

    const original = root.querySelector('[data-novel-part="original"]');
    const translation = root.querySelector('[data-novel-part="translation"]');

    if (original && translation) {
        return { original, translation };
    }

    // 이전 출력:
    // <span style="...font-weight:bold">원문</span><br>
    // <span style="...font-size:12px">번역</span>
    const children = Array.from(root.children);
    if (
        children.length === 3 &&
        children[0].tagName === 'SPAN' &&
        children[1].tagName === 'BR' &&
        children[2].tagName === 'SPAN'
    ) {
        const top = children[0];
        const bottom = children[2];
        const weight = top.style.fontWeight;

        const hasOutsideText = Array.from(root.childNodes).some(node =>
            node.nodeType === 3 && node.textContent.trim() !== ''
        );

        if (
            !hasOutsideText &&
            (weight === 'bold' || Number(weight) >= 600) &&
            bottom.style.fontSize &&
            isNovelTranslationLine(novelVisibleText(bottom.innerHTML))
        ) {
            return { original: top, translation: bottom };
        }
    }

    return null;
}

function novelHtmlToEditableText(html) {
    return String(html || '')
        .replace(/<strong\b[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
        .replace(/<b\b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
        .replace(/<em\b[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<div\b[^>]*>/gi, '\n')
        .replace(/<\/div>/gi, '')
        .replace(/<p\b[^>]*>/gi, '\n')
        .replace(/<\/p>/gi, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/^\n+|\n+$/g, '');
}

// 출력용 색상/크기 span만 제거.
// 사용자가 작성한 본문 및 내부 서식은 남긴다.
function readNovelToneContent(root) {
    const tone = findNovelToneElements(root);
    if (!tone) return null;

    const clone = root.cloneNode(true);
    const clonedTone = findNovelToneElements(clone);
    if (!clonedTone) return null;

    // 이름 볼드 span(data-novel-part="name")도 함께 벗김.
    const nameParts = Array.from(clone.querySelectorAll('[data-novel-part="name"]'));

    [...nameParts, clonedTone.original, clonedTone.translation].forEach(el => {
        const parent = el.parentNode;
        if (!parent) return;

        while (el.firstChild) {
            parent.insertBefore(el.firstChild, el);
        }
        parent.removeChild(el);
    });

    return novelHtmlToEditableText(clone.innerHTML);
}

function splitNovelDialogue(content) {
    let source = String(content || '');

    // 이미 출력용 span이 저장된 이전 데이터도 투톤 포장만 벗겨 처리.
    if (/<span\b/i.test(source)) {
        const temp = document.createElement('div');
        temp.innerHTML = source;

        const restored = readNovelToneContent(temp);
        if (restored !== null) source = restored;
    }

    const lines = source
        .replace(/\r\n?/g, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

    if (lines.length < 2) return null;

    const lastLine = lines[lines.length - 1];
    if (!isNovelTranslationLine(novelVisibleText(lastLine))) return null;

    return {
        original: lines.slice(0, -1),
        translation: lastLine
    };
}

// _문단 전체_의 바깥 밑줄만 제거.
// 내부 일부의 밑줄이나 **볼드** 및 별표 기울임은 건드리지 않음.
function stripNarrationParagraphUnderscores(content) {
    return String(content || '').replace(
        /(^|\n)([ \t]*)_(?!_)([^\n]+?)(?<!_)_([ \t]*)(?=\n|$)/g,
        '$1$2$3$4'
    );
}

// Apogee만 식별하여 일반 HTML 블록에는 여백을 추가하지 않음.
function isApogeeHtmlContent(content) {
    return /<div\b[^>]*\bclass\s*=\s*["'][^"']*\bapl\b[^"']*["']/i.test(String(content || ''));
}

// =========================================================================
// 에디터 UI
// =========================================================================

function renderEditor() {
    const list = document.getElementById('editorList');
    list.innerHTML = '';

    blocks.forEach((block, index) => {
        const item = document.createElement('div');
        item.className = 'block-item';
        item.id = `editor-block-${index}`;

        item.addEventListener('click', () => {
            scrollToPreview(index);
        });

        let customFields = '';
        let isBgm = false;
        let isEmpty = block.type === 'empty';
        let isDivider = block.type === 'divider';
        let isPolaroid = block.type === 'polaroid';
        let isNarration = block.type === 'narration';

        if (block.type === 'custom') {
            let validTextHex = /^#[0-9A-Fa-f]{6}$/i.test(block.customTextColor) ? block.customTextColor : '#8e8e93';
            let validBgHex = /^#[0-9A-Fa-f]{6}$/i.test(block.customBgColor) ? block.customBgColor : '#E2E8F0';
            let cName = block.customName || '';
            let cProf = block.customProfileUrl || '';

            customFields = `
                <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px;">
                    <div style="display: flex; gap: 8px;">
                        <div style="flex: 1; display: flex; align-items: center; gap: 4px;">
                            <input type="color" value="${validTextHex}" oninput="document.getElementById('custom-textcolor-text-${index}').value = this.value.toUpperCase(); updateBlockCustom(${index}, 'textColor', this.value.toUpperCase());" style="width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 4px; padding: 0; cursor: pointer; background: #fff; flex-shrink: 0;">
                            <input type="text" id="custom-textcolor-text-${index}" placeholder="글자색" value="${escapeHtml(block.customTextColor || '#8e8e93')}" oninput="updateBlockCustom(${index}, 'textColor', this.value); if(/^#[0-9A-Fa-f]{6}$/.test(this.value)) { this.previousElementSibling.value = this.value; }" style="flex: 1; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                        </div>
                        <div style="flex: 1; display: flex; align-items: center; gap: 4px;">
                            <input type="color" value="${validBgHex}" oninput="document.getElementById('custom-bgcolor-text-${index}').value = this.value.toUpperCase(); updateBlockCustom(${index}, 'bgColor', this.value.toUpperCase());" style="width: 24px; height: 24px; border: 1px solid var(--border); border-radius: 4px; padding: 0; cursor: pointer; background: #fff; flex-shrink: 0;">
                            <input type="text" id="custom-bgcolor-text-${index}" placeholder="배경색" value="${escapeHtml(block.customBgColor)}" oninput="updateBlockCustom(${index}, 'bgColor', this.value); if(/^#[0-9A-Fa-f]{6}$/.test(this.value)) { this.previousElementSibling.value = this.value; }" style="flex: 1; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                        </div>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <input type="text" placeholder="이름" value="${escapeHtml(cName)}" oninput="updateBlockCustom(${index}, 'customName', this.value)" style="flex: 1; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                        <input type="text" placeholder="프로필 URL" value="${escapeHtml(cProf)}" oninput="updateBlockCustom(${index}, 'customProfileUrl', this.value)" style="flex: 2; font-size: 11px; padding: 4px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                    </div>
                </div>
            `;
        } else if (block.type === 'bgm') {
            isBgm = true;
            customFields = `
                <div style="display: flex; gap: 10px; margin-bottom: 8px;">
                    <input type="text" placeholder="음악 제목" value="${escapeHtml(block.bgmTitle)}" onclick="scrollToPreview(${index})" onfocus="scrollToPreview(${index})" onchange="updateBlockCustom(${index}, 'bgmTitle', this.value)" style="flex: 1; font-size: 11px; padding: 6px; margin: 0; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                    <input type="text" placeholder="유튜브 링크" value="${escapeHtml(block.bgmUrl)}" onclick="scrollToPreview(${index})" onfocus="scrollToPreview(${index})" onchange="updateBlockCustom(${index}, 'bgmUrl', this.value)" style="flex: 1.5; font-size: 11px; padding: 6px; margin: 0; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                </div>
            `;
        } else if (block.type === 'polaroid') {
            customFields = `
                <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 8px;">
                    <input type="text" placeholder="이미지 URL" value="${escapeHtml(block.content)}" onchange="updateBlockContent(${index}, this.value)" style="font-size: 11px; padding: 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                    <div style="display: flex; gap: 8px;">
                        <input type="text" placeholder="날짜 입력 (선택)" value="${escapeHtml(block.polaroidDate || '')}" onchange="updateBlockCustom(${index}, 'polaroidDate', this.value)" style="flex: 1; font-size: 11px; padding: 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                        <input type="text" placeholder="캡션 입력 (선택)" value="${escapeHtml(block.polaroidCaption || '')}" onchange="updateBlockCustom(${index}, 'polaroidCaption', this.value)" style="flex: 2; font-size: 11px; padding: 6px; border: 1px solid var(--border); border-radius: 4px; background: var(--input-bg); color: var(--text-main);">
                    </div>
                </div>
            `;
        }

        let hideTextarea = ['empty', 'bgm', 'polaroid'].includes(block.type);
        let narrationToolbar = '';

        if (isNarration) {
            narrationToolbar = `
                <div style="display: flex; gap: 4px; margin-bottom: 6px; padding: 4px; background: var(--input-bg); border: 1px solid var(--border); border-radius: 6px; overflow-x: auto;">
                    <button class="btn-secondary btn-small" style="padding: 2px 8px; font-weight: bold;" onclick="insertFmt(${index}, '**')">B</button>
                    <button class="btn-secondary btn-small" style="padding: 2px 8px; font-style: italic; font-family: serif;" onclick="insertFmt(${index}, '*')">I</button>
                    <button class="btn-secondary btn-small" style="padding: 2px 8px; text-decoration: line-through;" onclick="insertFmt(${index}, '~~')">S</button>
                    <button class="btn-secondary btn-small" style="padding: 2px 8px; text-decoration: underline;" onclick="insertFmt(${index}, '++')">U</button>
                    <span style="width: 1px; background: var(--border); margin: 0 2px;"></span>
                    <button class="btn-secondary btn-small" style="padding: 2px 8px;" onclick="insertFmt(${index}, '%%')" title="인용구">❞</button>
                    <button class="btn-secondary btn-small" style="padding: 2px 8px;" onclick="insertFmt(${index}, '==')" title="형광펜">✏️</button>
                </div>
            `;
        }

        item.innerHTML = `
            <div style="display: flex; justify-content: center; align-items: center; gap: 6px; margin-bottom: 5px;">
                <span style="font-size:11px; font-weight:bold; color:var(--text-muted);">#${index + 1}</span>
                <button class="btn-small btn-secondary" onclick="addBlock('narration', ${index})">⬆ 이 위에 추가</button>
                <div style="display:flex; gap:2px; background:var(--input-bg); border:1px solid var(--border); border-radius:4px; overflow:hidden;">
                    <button class="btn-secondary" style="border:none; border-radius:0; padding:2px 6px;" onclick="moveBlockUp(${index})" title="위로 이동">▲</button>
                    <button class="btn-secondary" style="border:none; border-radius:0; padding:2px 6px; border-left:1px solid var(--border); border-right:1px solid var(--border);" onclick="moveBlockDown(${index})" title="아래로 이동">▼</button>
                    <input type="number" id="move-input-${index}" style="width:36px; padding:2px; font-size:11px; border:none; text-align:center; background:transparent; color:var(--text-main);" placeholder="${index + 1}">
                    <button class="btn-secondary" style="border:none; border-radius:0; padding:2px 6px; border-left:1px solid var(--border);" onclick="moveBlockTo(${index}, 'move-input-${index}')">이동</button>
                </div>
            </div>
            <div class="block-header">
                <div style="display: flex; gap: 8px; align-items: center;">
                    <select class="block-type" onchange="changeBlockType(${index}, this.value)" style="background: var(--input-bg); color: var(--text-main); border: 1px solid var(--border); border-radius: 4px; padding: 4px;">
                        <option value="title" ${block.type === 'title' ? 'selected' : ''}>제목</option>
                        <option value="narration" ${block.type === 'narration' ? 'selected' : ''}>나레이션</option>
                        <option value="javier" ${block.type === 'javier' ? 'selected' : ''}>Javier 대사</option>
                        <option value="ines" ${block.type === 'ines' ? 'selected' : ''}>Ines 대사</option>
                        <option value="mob" ${block.type === 'mob' ? 'selected' : ''}>모브 대사</option>
                        <option value="custom" ${block.type === 'custom' ? 'selected' : ''}>제3자 대사</option>
                        <option value="bgm" ${block.type === 'bgm' ? 'selected' : ''}>BGM 재생</option>
                        <option value="thought" ${block.type === 'thought' ? 'selected' : ''}>속마음</option>
                        <option value="status" ${block.type === 'status' ? 'selected' : ''}>상태창</option>
                        <option value="postit" ${block.type === 'postit' ? 'selected' : ''}>포스트잇</option>
                        <option value="polaroid" ${block.type === 'polaroid' ? 'selected' : ''}>폴라로이드</option>
                        <option value="divider" ${block.type === 'divider' ? 'selected' : ''}>구분선</option>
                        <option value="dday" ${block.type === 'dday' ? 'selected' : ''}>작은 텍스트</option>
                        <option value="image" ${block.type === 'image' ? 'selected' : ''}>이미지</option>
                        <option value="html" ${block.type === 'html' ? 'selected' : ''}>HTML</option>
                        <option value="empty" ${block.type === 'empty' ? 'selected' : ''}>공백 줄</option>
                    </select>
                    <button class="btn-small btn-quick-javier" onclick="changeBlockType(${index}, 'javier')">Javier</button>
                    <button class="btn-small btn-quick-ines" onclick="changeBlockType(${index}, 'ines')">Ines</button>
                    <button class="btn-small btn-quick-status" onclick="changeBlockType(${index}, 'narration')">나레이션</button>
                </div>
                <div class="block-actions">
                    <button class="btn-small btn-danger" onclick="deleteBlock(${index})">삭제</button>
                </div>
            </div>
            ${customFields}
            ${isEmpty ? `<div style="text-align:center; color:var(--text-muted); font-size:12px; padding:10px; background:var(--input-bg); border-radius:4px; border:1px solid var(--border);">[공백 줄 - 화면을 띄우는 용도]</div>`
                : isBgm ? ``
                : isPolaroid ? ``
                : isDivider ? `
                    <select onchange="updateBlockContent(${index}, this.value)" style="width: 100%; padding: 8px; border: 1px solid var(--border); border-radius: 4px; font-size: 12px; font-family: inherit; background: var(--input-bg); color: var(--text-main);">
                        <option value="solid-black" ${block.content === 'solid-black' ? 'selected' : ''}>검은 1자선</option>
                        <option value="solid-gray" ${block.content === 'solid-gray' ? 'selected' : ''}>회색 1자선</option>
                        <option value="dashed-gray" ${block.content === 'dashed-gray' ? 'selected' : ''}>회색 점선</option>
                        <option value="dots" ${block.content === 'dots' ? 'selected' : ''}>점점점 (···)</option>
                        <option value="diamond" ${block.content === 'diamond' ? 'selected' : ''}>다이아몬드 (─ ◇ ─)</option>
                    </select>
                `
                : `
                    ${narrationToolbar}
                    <textarea id="textarea-${index}" rows="2" onclick="scrollToPreview(${index})" onfocus="scrollToPreview(${index})" oninput="updateBlockContent(${index}, this.value)" onchange="updateBlockContent(${index}, this.value); saveState();" onkeydown="handleTextareaKeydown(event, ${index})">${escapeHtml(block.content)}</textarea>
                `}
            <div style="text-align: center; margin-top: 5px;">
                <button class="btn-small btn-secondary" onclick="addBlock('narration', ${index + 1})">⬇ 이 아래에 추가</button>
            </div>
        `;

        list.appendChild(item);
    });

    updateCustomCharacterPanel();
    updateOutput();
}

function syncPreviewToBlocks() {
    blocks.forEach((block, index) => {
        const el = document.getElementById(`preview-block-${index}`);
        if (!el) return;

        if (block.type === 'status' || block.type === 'html') {
            block.content = el.innerHTML;
        } else if (['javier', 'ines', 'mob', 'custom', 'narration', 'thought', 'title', 'dday', 'postit', 'polaroid'].includes(block.type)) {
            if (block.type === 'postit') {
                const txtDiv = el.querySelectorAll('div')[1];

                if (txtDiv) {
                    let htmlText = txtDiv.innerHTML
                        .replace(/<br\s*[\/]?>/gi, '\n')
                        .replace(/<div[^>]*>/gi, '\n')
                        .replace(/<\/div>/gi, '')
                        .replace(/<p[^>]*>/gi, '\n')
                        .replace(/<\/p>/gi, '')
                        .replace(/&nbsp;/gi, ' ');

                    block.content = htmlText.replace(/^\n+|\n+$/g, '');

                    let ta = document.getElementById(`textarea-${index}`);
                    if (ta && document.activeElement !== ta && document.activeElement !== el) {
                        ta.value = block.content;
                    }
                }
            } else if (block.type === 'polaroid') {
                const img = el.querySelector('img');
                if (img) block.content = img.src;

                const textContainer = el.children[2];
                if (textContainer) {
                    const txtDivs = textContainer.querySelectorAll('div');
                    if (txtDivs.length >= 2) {
                        block.polaroidDate = txtDivs[0].innerText || txtDivs[0].textContent;
                        block.polaroidCaption = txtDivs[1].innerText || txtDivs[1].textContent;
                    }
                }
            } else {
                let target = el;

                if (block.type === 'dday') {
                    target = el.querySelector('span');
                } else if ((outputMode === 'bubble1' || outputMode === 'bubble2') && el.classList.contains('scroll-msg-box')) {
                    if (outputMode === 'bubble2') {
                        let clone = el.querySelector('.m-bubble').cloneNode(true);
                        let tail = clone.querySelector('.bubble-tail');
                        if (tail) tail.remove();
                        target = clone;
                    } else {
                        target = el.children[1];
                    }
                }

                if (target) {
                    // [수정] 투톤 출력용 span을 본문에 다시 저장하지 않음.
                    const restoredNovelText = isDialogueBlockType(block.type)
                        ? readNovelToneContent(target)
                        : null;

                    let htmlText;

                    if (restoredNovelText !== null) {
                        htmlText = restoredNovelText;
                    } else {
                        htmlText = target.innerHTML;
                        htmlText = htmlText.replace(/<br\s*[\/]?>/gi, '\n');
                        htmlText = htmlText.replace(/<div[^>]*>/gi, '\n');
                        htmlText = htmlText.replace(/<\/div>/gi, '');
                        htmlText = htmlText.replace(/<p[^>]*>/gi, '\n');
                        htmlText = htmlText.replace(/<\/p>/gi, '');
                        htmlText = htmlText.replace(/&nbsp;/gi, ' ');
                        htmlText = htmlText.replace(/^\n+|\n+$/g, '');
                    }

                    block.content = htmlText;

                    let ta = document.getElementById(`textarea-${index}`);
                    if (ta && document.activeElement !== ta && document.activeElement !== el) {
                        ta.value = block.content;
                    }
                }
            }
        }
    });

    updateOutput(true);
    debounceSaveState();
}

function formatBubbleText(text) {
    if (!text) return '';
    let lines = text.split('\n');

    return lines.map(l => {
        let t = l.replace(/\*\*([^*]+)\*\*/g, '<strong style="font-weight: 600;">$1</strong>');
        t = t.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em style="font-style: italic;">$1</em>');
        return t;
    }).join('<br>');
}

// =========================================================================
// 출력
// =========================================================================

function updateOutput(skipPreviewUpdate = false) {
    syncBgToggleDefaultByVersion();

    const padX = (outputVersion === 2) ? layoutPad[2].x : layoutPad[1].x;
    const padTop = layoutPad[1].top;
    const padBottom = layoutPad[1].bottom;
    refreshLayoutPadUI();

    const javierTextColor = document.getElementById('javierTextColor').value || (isDarkMode ? '#ffb07c' : '#ffb07c');
    const inesTextColor = document.getElementById('inesTextColor').value || '#9ec5fe';

    // 모브는 사용자가 지정한 색상을 다크모드에서도 그대로 사용.
    const mobTextColorEl = document.getElementById('mobTextColor');
    const mobTextColor = (mobTextColorEl ? mobTextColorEl.value : '') || '#8e8e93';

    const javierBubbleTextColor = document.getElementById('javierBubbleTextColor') ? document.getElementById('javierBubbleTextColor').value : '#d96b27';
    const javierBgColor = document.getElementById('javierBgColor') ? document.getElementById('javierBgColor').value : '#fff0e6';
    const inesBubbleTextColor = document.getElementById('inesBubbleTextColor') ? document.getElementById('inesBubbleTextColor').value : '#5b8ce0';
    const inesBgColor = document.getElementById('inesBgColor') ? document.getElementById('inesBgColor').value : '#eef4ff';
    const mobBubbleTextColor = document.getElementById('mobBubbleTextColor') ? document.getElementById('mobBubbleTextColor').value : '#3a414d';
    const mobBgColor = document.getElementById('mobBgColor') ? document.getElementById('mobBgColor').value : '#eff1f5';

    const narrColor = document.getElementById('narrColor').value || (isDarkMode ? '#A0A0B4' : '#48484A');
    const narrItalic = document.getElementById('narrItalic').checked ? 'italic' : 'normal';

    const cTitle = isDarkMode ? '#F9F9F8' : '#1c1c1e';
    const cStatusBg = isDarkMode ? '#242424' : '#fdfdfd';
    const cStatusBorder = isDarkMode ? '#444444' : '#eeeeee';
    const cStatusText = isDarkMode ? '#dddddd' : '#555555';
    const cBoxBg = isDarkMode ? '#2a2a2a' : '#ffffff';
    const cBoxBorder = isDarkMode ? '#444444' : '#f0f0f0';
    const cMuted = isDarkMode ? '#aaaaaa' : '#999999';
    const cMainText = isDarkMode ? '#F9F9F8' : '#444444';
    const cBadgeBg = isDarkMode ? '#444444' : '#f6f6f6';
    const cBadgeText = isDarkMode ? '#dddddd' : '#666666';
    const cAlertBg = isDarkMode ? '#2a2a2a' : '#fcfcfc';
    const cAlertBorder = isDarkMode ? '#555555' : '#cccccc';
    const cProgressBar = isDarkMode ? '#444444' : '#eeeeee';

    const customBgToggleEl = document.getElementById('customBgToggle');
    const customBgColorEl = document.getElementById('customBgColor');
    const useCustomBg = customBgToggleEl ? customBgToggleEl.checked : false;

    let wrapperBgColor = 'transparent';
    if (useCustomBg && customBgColorEl && /^#[0-9A-Fa-f]{6}$/.test(customBgColorEl.value)) {
        wrapperBgColor = customBgColorEl.value;
    }

    let innerContent = '';
    let hasBgm = false;
    let prevValidType = null;
    let lastCustomTextColor = null;
    let lastCustomName = null;
    let consecutivePostitCount = 0;
    let consecutivePolaroidCount = 0;
    let gapBlock = currentBlockGap + 'px';
    let gapInner = currentInnerGap + 'px';

    blocks.forEach((block, index) => {
        if (!block.content.trim() && !['html', 'bgm', 'empty', 'divider', 'polaroid'].includes(block.type)) return;

        let curr = block.type;
        let isCurrDiag = ['javier', 'ines', 'mob', 'custom'].includes(curr);
        let isPrevDiag = prevValidType && ['javier', 'ines', 'mob', 'custom'].includes(prevValidType);
        let isCurrNarration = ['narration', 'thought'].includes(curr);
        let isPrevNarration = prevValidType && ['narration', 'thought'].includes(prevValidType);
        let isSameAsPrev = false;

        if (isCurrDiag && prevValidType === curr) {
            if (curr === 'custom') {
                if (lastCustomTextColor === block.customTextColor && lastCustomName === block.customName) {
                    isSameAsPrev = true;
                }
            } else {
                isSameAsPrev = true;
            }
        }

        if (curr === 'postit') {
            consecutivePostitCount++;
        } else {
            consecutivePostitCount = 0;
        }

        if (curr === 'polaroid') {
            consecutivePolaroidCount++;
        } else {
            consecutivePolaroidCount = 0;
        }

        let mt = '0px';

        if (curr !== 'empty' && curr !== 'divider') {
            if (prevValidType) {
                if (isPrevDiag && isCurrDiag) {
                    mt = isSameAsPrev ? gapInner : gapBlock;
                } else if (isPrevNarration && isCurrNarration) {
                    mt = gapInner;
                } else {
                    mt = gapBlock;
                }
            }
        }

        let htmlStr = '';

        if (block.type === 'empty') {
            htmlStr = `<div id="preview-block-${index}" data-type="empty" onclick="focusAndScrollBlock(${index}, true)" style="height: 30px; width: 100%; cursor: pointer;"></div>\n`;
        } else if (block.type === 'divider') {
            let dStyle = block.content || 'solid-gray';
            let dividerInner = '';

            if (dStyle === 'solid-black') {
                dividerInner = `<div style="width: 100%; height: 1px; background-color: ${isDarkMode ? '#F9F9F8' : '#333333'};"></div>`;
            } else if (dStyle === 'solid-gray') {
                dividerInner = `<div style="width: 100%; height: 1px; background-color: ${isDarkMode ? '#555555' : '#e5e5ea'};"></div>`;
            } else if (dStyle === 'dashed-gray') {
                dividerInner = `<div style="width: 100%; border-top: 1px dashed ${isDarkMode ? '#666666' : '#c7c7cc'};"></div>`;
            } else if (dStyle === 'dots') {
                dividerInner = `<div style="display: flex; gap: 16px; align-items: center; justify-content: center;"><div style="width: 4px; height: 4px; background-color: ${isDarkMode ? '#666666' : '#aeaeb2'}; border-radius: 50%;"></div><div style="width: 4px; height: 4px; background-color: ${isDarkMode ? '#666666' : '#aeaeb2'}; border-radius: 50%;"></div><div style="width: 4px; height: 4px; background-color: ${isDarkMode ? '#666666' : '#aeaeb2'}; border-radius: 50%;"></div></div>`;
            } else if (dStyle === 'diamond') {
                dividerInner = `<div style="display: flex; align-items: center; width: 100%;"><div style="flex: 1; height: 1px; background-color: ${isDarkMode ? '#555555' : '#e5e5ea'};"></div><div style="width: 9px; height: 9px; border: 1px solid ${isDarkMode ? '#666666' : '#c7c7cc'}; background-color: transparent; transform: rotate(45deg); margin: 0 15px;"></div><div style="flex: 1; height: 1px; background-color: ${isDarkMode ? '#555555' : '#e5e5ea'};"></div></div>`;
            }

            htmlStr = `<div id="preview-block-${index}" data-type="divider" data-style="${dStyle}" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: 30px 0; padding: 0; display: flex; justify-content: center; align-items: center;">${dividerInner}</div>\n`;
        } else {
            let lines = block.content.split('\n');
            let divContent = lines.map(l => applyTextStyles(l)).join('<br>');

            if (block.type === 'title') {
                htmlStr = `<div id="preview-block-${index}" data-type="title" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: ${mt} 0 0; padding: 10px 0; font-size: 18pt; font-weight: bold; text-align: left; color: ${cTitle};">${applyTextStyles(block.content)}</div>\n`;
            } else if ((outputMode === 'bubble1' || outputMode === 'bubble2') && isCurrDiag) {
                function extractProfileUrl(rawVal) {
                    if (!rawVal) return '';
                    let cleaned = rawVal.trim();
                    let match = cleaned.match(/\[.*?\]\((.*?)\)/);
                    return match && match[1] ? match[1].trim() : cleaned;
                }

                let bgColor = '';
                let textColor = '';
                let imageUrl = '';
                let charName = '';

                let javierUrlEl = document.getElementById('javierProfileUrl');
                let inesUrlEl = document.getElementById('inesProfileUrl');
                let mobUrlEl = document.getElementById('mobProfileUrl');

                if (curr === 'javier') {
                    bgColor = javierBgColor;
                    textColor = javierBubbleTextColor;
                    imageUrl = extractProfileUrl(javierUrlEl ? javierUrlEl.value : '') || 'https://i.ibb.co/VYrHdHd8/IMG-6825.jpg';
                    let nameEl = document.getElementById('javierName');
                    charName = nameEl ? nameEl.value : 'Javier Espinoza';
                } else if (curr === 'ines') {
                    bgColor = inesBgColor;
                    textColor = inesBubbleTextColor;
                    imageUrl = extractProfileUrl(inesUrlEl ? inesUrlEl.value : '') || 'https://i.ibb.co/Rkb6NzhF/IMG-0550.jpg';
                    let nameEl = document.getElementById('inesName');
                    charName = nameEl ? nameEl.value : 'Ines Hartmann';
                } else if (curr === 'mob') {
                    bgColor = mobBgColor;
                    textColor = mobBubbleTextColor;
                    imageUrl = extractProfileUrl(mobUrlEl ? mobUrlEl.value : '') || 'https://i.ibb.co/jP5RR5gx/IMG-6832.jpg';
                    let nameEl = document.getElementById('mobName');
                    charName = nameEl ? nameEl.value : 'Mob';
                } else {
                    bgColor = block.customBgColor || '#E2E8F0';
                    textColor = block.customTextColor || '#333333';
                    imageUrl = extractProfileUrl(block.customProfileUrl) || `ml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Crect width='100' height='100' fill='${escapeHtml(bgColor).replace('#', '%23')}'/%3E%3C/svg%3E`;
                    charName = block.customName || '제3자';
                }

                let isInes = (curr === 'ines');

                if (outputMode === 'bubble1') {
                    let avatarHtml = '';

                    if (isSameAsPrev) {
                        avatarHtml = `<div style="flex-shrink: 0; width: 36px; height: 0;"></div>`;
                    } else {
                        avatarHtml = `<div class="av" style="flex-shrink: 0; width: 36px; height: 36px; border-radius: 50%; overflow: hidden; box-shadow: 0 2px 5px rgba(0,0,0,0.1); border: 2px solid ${bgColor};"><img src="${imageUrl}" alt="Profile" style="width: 100%; height: 100%; object-fit: cover; display: block; background-color: #f0f0f0;"></div>`;
                    }

                    let alignStyle = isInes ? 'flex-direction: row-reverse;' : '';

                    htmlStr = `<div id="preview-block-${index}" data-type="${curr}" onclick="focusAndScrollBlock(${index}, true)" class="scroll-msg-box" style="width: 100%; max-width: 600px; margin-top: ${mt}; margin-bottom: 0px; display: flex; ${alignStyle} align-items: flex-start; gap: 15px;">${avatarHtml}<div style="background-color: ${bgColor}; color: ${textColor}; padding: 12px 18px; border-radius: 14px; box-shadow: 0 1px 2px rgba(0,0,0,0.05); width: fit-content; margin: 0 !important;">${formatBubbleText(block.content)}</div></div>\n`;
                } else if (outputMode === 'bubble2') {
                    let avatarHtml = '';
                    let nameHtml = '';
                    let tailHtml = '';

                    if (!isSameAsPrev) {
                        let avPos = isInes ? 'right: 0;' : 'left: 0;';
                        avatarHtml = `<div class="av" style="position: absolute; ${avPos} top: 0; width: 36px; height: 36px; border-radius: 0; overflow: hidden; box-shadow: 0 2px 5px rgba(0,0,0,0.1); border: 2px solid ${bgColor};"><img src="${imageUrl}" alt="Profile" style="width: 100%; height: 100%; object-fit: cover; display: block; background-color: #f0f0f0;"></div>`;

                        if (charName.trim() !== '') {
                            let nameAlign = isInes ? 'text-align: right;' : 'text-align: left;';
                            nameHtml = `<div class="m-name" style="font-size: 11.5px; font-weight: 600; margin: 0 3px 4px; color: ${textColor}; ${nameAlign}">${escapeHtml(charName)}</div>`;
                        }

                        let tailPos = isInes
                            ? `right: -8px; border-top: 2px solid transparent; border-bottom: 14px solid transparent; border-left: 12px solid ${bgColor};`
                            : `left: -8px; border-top: 2px solid transparent; border-bottom: 14px solid transparent; border-right: 12px solid ${bgColor};`;

                        tailHtml = `<div class="bubble-tail" style="position: absolute; top: 8px; ${tailPos} z-index: -1;"></div>`;
                    }

                    let containerPadding = isInes ? 'padding-right: 50px;' : 'padding-left: 50px;';
                    let containerFlex = isInes ? 'display: flex; flex-direction: column; align-items: flex-end;' : '';

                    htmlStr = `<div id="preview-block-${index}" data-type="${curr}" onclick="focusAndScrollBlock(${index}, true)" class="scroll-msg-box" style="position: relative; ${containerPadding} margin-top: ${mt}; margin-bottom: 0px; ${containerFlex}">${avatarHtml}${nameHtml}<div class="m-bubble" style="position: relative; display: block; background-color: ${bgColor}; color: ${textColor}; padding: 12px 18px; border-radius: 14px; width: fit-content; box-shadow: 0 1px 2px rgba(0,0,0,0.05); text-align: left; margin: 0 !important;">${tailHtml}${formatBubbleText(block.content)}</div></div>\n`;
                }
            } else if (isCurrDiag) {
                let textColor;

                if (curr === 'javier') {
                    textColor = javierTextColor;
                } else if (curr === 'ines') {
                    textColor = inesTextColor;
                } else if (curr === 'mob') {
                    textColor = mobTextColor;
                } else {
                    textColor = block.customTextColor || '#8e8e93';
                }

                // [수정] 소설 모드에서만 원문/번역 투톤 적용.
                // 출력용 span은 data-novel-part로 구별하여 재편집 시 제거.
                const dialogueParts = outputMode === 'novel'
                    ? splitNovelDialogue(block.content)
                    : null;

                // 소설형 제3자 설정도 HTML 재불러오기 시 보존.
                const customAttrs = curr === 'custom'
                    ? ` data-custom-name="${escapeHtml(block.customName || '')}" data-custom-bg="${escapeHtml(block.customBgColor || '#E2E8F0')}" data-custom-profile="${escapeHtml(block.customProfileUrl || '')}"`
                    : '';

                if (dialogueParts) {
                    // "이름 |" 부분만 볼드, 대사(원문)는 볼드 해제.
                    const topHtml = dialogueParts.original
                        .map(line => {
                            const m = line.match(/^([^|｜│"“「『<]+?)\s*([|｜│])\s*([\s\S]*)$/);
                            if (!m || !m[3]) return applyTextStyles(line);
                            return `<span data-novel-part="name" style="font-weight: bold;">${applyTextStyles(m[1] + ' ' + m[2])}</span> ${applyTextStyles(m[3])}`;
                        })
                        .join('<br>');

                    const transHtml = applyTextStyles(dialogueParts.translation);
                    const baseSize = Number(currentFontSize);
                    const transSize = Math.max((Number.isFinite(baseSize) ? baseSize : 13) - 1, 1);

                    htmlStr = `<div id="preview-block-${index}" data-type="${curr}"${customAttrs} data-novel-tone="1" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: ${mt} 0 0; padding: 5px 0; text-align: left;"><span data-novel-part="original" style="color: ${narrColor}; font-weight: normal;">${topHtml}</span><br><span data-novel-part="translation" style="color: ${textColor}; font-size: ${transSize}px; font-weight: normal;">${transHtml}</span></div>\n`;
                } else {
                    // 번역 없는 대사는 기존의 캐릭터 색상 출력 유지.
                    htmlStr = `<div id="preview-block-${index}" data-type="${curr}"${customAttrs} onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: ${mt} 0 0; padding: 5px 0; color: ${textColor}; text-align: left;">${divContent}</div>\n`;
                }
            } else if (block.type === 'bgm') {
                hasBgm = true;
                let vid = extractVideoId(block.bgmUrl);

                htmlStr = `<div id="preview-block-${index}" data-type="bgm" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: 10px 0; text-align: center;"><div style="display: inline-flex; align-items: center; background-color: ${isDarkMode ? '#333' : '#ffffff'}; border: 1px solid ${isDarkMode ? '#444' : '#e5e5ea'}; border-radius: 20px; padding: 4px 12px; gap: 8px; font-size: 11px; color: ${isDarkMode ? '#ccc' : '#8e8e93'}; box-shadow: 0 1px 2px rgba(0,0,0,0.02); line-height: 1;"><span style="display: flex; align-items: center; color: ${isDarkMode ? '#888' : '#aeaeb2'};"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg></span><span style="max-width: 120px; padding: 0 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: ${isDarkMode ? '#F9F9F8' : '#3a3a3c'};">${block.bgmTitle || 'BGM'}</span><span style="color: ${isDarkMode ? '#555' : '#d1d1d6'};">|</span><div style="display: flex; align-items: center; gap: 4px;"><div onclick="playBGM('${vid}', '${block.bgmTitle}')" style="cursor: pointer; width: 18px; height: 18px; border-radius: 50%; background-color: ${isDarkMode ? '#444' : '#f2f2f7'}; display: flex; align-items: center; justify-content: center; transition: 0.2s;" title="재생"><svg width="8" height="8" viewBox="0 0 24 24" fill="${isDarkMode ? '#F9F9F8' : '#3a3a3c'}"><path d="M8 5v14l11-7z"/></svg></div><div onclick="stopBGM()" style="cursor: pointer; width: 18px; height: 18px; border-radius: 50%; background-color: ${isDarkMode ? '#444' : '#f2f2f7'}; display: flex; align-items: center; justify-content: center; transition: 0.2s;" title="정지"><svg width="7" height="7" viewBox="0 0 24 24" fill="${isDarkMode ? '#F9F9F8' : '#3a3a3c'}"><path d="M6 6h12v12H6z"/></svg></div></div></div></div>\n`;
            } else if (block.type === 'status') {
                if (block.content.trim().startsWith('<div')) {
                    htmlStr = `<div id="preview-block-${index}" data-type="status" onclick="focusAndScrollBlock(${index}, true)" style="max-width: 500px; width: 100%; margin: 40px auto; padding: 15px 12px; background-color: ${cStatusBg}; border: 1px solid ${cStatusBorder}; border-radius: 6px; color: ${cStatusText};">\n${block.content}\n</div>\n`;
                } else {
                    let sData = {};

                    lines.forEach(line => {
                        let getVal = () => {
                            let idx = line.search(/[|:]/);
                            let rawText = idx !== -1 ? line.substring(idx + 1).trim() : line.replace(/^.*? /, '').trim();
                            return applyTextStyles(rawText);
                        };

                        if (line.includes('🗓')) sData.date = getVal();
                        else if (line.includes('💍')) sData.ring = getVal();
                        else if (line.includes('📍')) sData.loc = getVal();
                        else if (line.includes('👕')) sData.outfit = getVal();
                        else if (line.includes('👥')) sData.state = getVal();
                        else if (line.includes('💭')) sData.thought = getVal();
                        else if (line.includes('🔔')) sData.alert = getVal();
                        else if (line.includes('🚨')) sData.guide = getVal();
                        else if (line.includes('💕')) sData.affection = getVal().replace(/뱅\s*→\s*(유이|민정)/g, '').replace(/호감도/g, '').replace(/^[|\s:]+/, '');
                        else if (line.includes('❤') || line.includes('🔥')) sData.nsfw = getVal();
                        else if (line.includes('🔫')) sData.tmi = getVal();
                        else if (line.includes('✏')) sData.doodle = getVal();
                        else if (line.includes('📰')) sData.interview = getVal();
                        else if (line.includes('💘')) sData.relation = getVal();
                    });

                    let statusHtml = `<div id="preview-block-${index}" data-type="status" onclick="focusAndScrollBlock(${index}, true)" style="max-width: 500px; width: 100%; margin: 40px auto; padding: 15px 12px; background-color: ${cStatusBg}; border: 1px solid ${cStatusBorder}; border-radius: 6px; color: ${cStatusText};">`;

                    if (sData.date || sData.loc) {
                        let dateHtml = '<div></div>';

                        if (sData.date) {
                            let parts = sData.date.split('/');
                            let mainDate = parts[0]?.trim() || '';
                            let subDate = parts[1]?.trim() || '';

                            dateHtml = `<div><div style="font-size: 12px; color: ${cMainText};">🗓️ ${mainDate}</div>${subDate ? `<div style="font-size: 11px; color: ${cMuted}; margin-top: 2px;">${subDate}</div>` : ''}</div>`;
                        }

                        let locHtml = '<div></div>';
                        if (sData.loc) {
                            locHtml = `<div style="text-align: right; font-size: 12px; color: ${cMainText};">📍 ${sData.loc}</div>`;
                        }

                        statusHtml += `<div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid ${cBoxBorder}; padding-bottom: 8px; margin-bottom: 8px;">${dateHtml}${locHtml}</div>`;
                    }

                    if (sData.ring) {
                        statusHtml += `<div style="font-size: 11px; color: ${cStatusText}; margin-bottom: 10px; line-height: 1.5; word-break: break-all;">${sData.ring}</div>`;
                    }

                    if (sData.outfit) {
                        if (sData.outfit.includes('/')) {
                            let parts = sData.outfit.split('/');
                            let p1 = parts[0].trim();
                            let p2 = parts.slice(1).join('/').trim();

                            statusHtml += `<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px; margin-bottom: 10px;"><div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; padding: 8px 10px; border-radius: 4px;"><div style="font-size: 11px; color: ${cMuted}; margin-bottom: 2px;">👕 OUTFIT</div><div style="font-size: 12px; color: ${cMainText}; line-height: 1.4;">${p1}</div></div><div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; padding: 8px 10px; border-radius: 4px;"><div style="font-size: 11px; color: ${cMuted}; margin-bottom: 2px;">👕 OUTFIT</div><div style="font-size: 12px; color: ${cMainText}; line-height: 1.4;">${p2}</div></div></div>`;
                        } else {
                            statusHtml += `<div style="margin-bottom: 10px;"><div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; padding: 8px 10px; border-radius: 4px;"><div style="font-size: 11px; color: ${cMuted}; margin-bottom: 2px;">👕 OUTFIT</div><div style="font-size: 12px; color: ${cMainText}; line-height: 1.4;">${sData.outfit}</div></div></div>`;
                        }
                    }

                    if (sData.state || sData.thought) {
                        statusHtml += `<div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; border-radius: 4px; padding: 10px; margin-bottom: 10px;">`;

                        if (sData.state) {
                            statusHtml += `<div style="${sData.thought ? 'margin-bottom: 8px;' : ''}"><span style="font-size: 11px; background-color: ${cBadgeBg}; color: ${cBadgeText}; padding: 2px 4px; border-radius: 2px;">👥 STATE</span><div style="margin-top: 4px; font-size: 12px; color: ${cMainText}; line-height: 1.5;">${sData.state}</div></div>`;
                        }

                        if (sData.state && sData.thought) {
                            statusHtml += `<hr style="border: 0; border-top: 1px dashed ${cBoxBorder}; margin: 8px 0;">`;
                        }

                        if (sData.thought) {
                            statusHtml += `<div><span style="font-size: 11px; background-color: ${cBadgeBg}; color: ${cBadgeText}; padding: 2px 4px; border-radius: 2px;">💭 INNER THOUGHT</span><div style="margin-top: 4px; font-size: 12px; color: ${cStatusText}; font-style: italic; line-height: 1.5;">${sData.thought}</div></div>`;
                        }

                        statusHtml += `</div>`;
                    }

                    if (sData.alert || sData.guide || sData.affection) {
                        statusHtml += `<div style="background-color: ${cAlertBg}; border-left: 3px solid ${cAlertBorder}; padding: 8px 10px; margin-bottom: 10px;">`;

                        if (sData.alert) {
                            statusHtml += `<div style="font-size: 12px; color: ${cStatusText}; margin-bottom: ${(sData.guide || sData.affection) ? '6px' : '0'};"><span class="bell">🔔</span> ${sData.alert}</div>`;
                        }

                        if (sData.guide) {
                            let parts = sData.guide.split('|').map(s => s.trim());
                            let val = parts[0] || '0%';
                            let state = parts[1] || '';
                            let desc = parts[2] || '';
                            let num = val.replace(/[^0-9]/g, '');

                            statusHtml += `<div style="margin-bottom: ${sData.affection ? '6px' : '0'};"><div style="display: flex; justify-content: space-between; font-size: 11px; color: ${cMuted}; margin-bottom: 3px;"><span>🚨 가이딩 필요 수치</span><span>${val} ${state ? ` (${state})` : ''}</span></div><div style="background-color: ${cProgressBar}; height: 4px; border-radius: 2px; overflow: hidden;"><div style="width: ${num}%; height: 100%; background-color: #A8E6CF;"></div></div>${desc ? `<div style="font-size: 10px; color: ${cMuted}; margin-top: 2px; text-align: right;">${desc}</div>` : ''}</div>`;
                        }

                        if (sData.affection) {
                            let val = sData.affection;
                            let mainVal = val;
                            let bracketText = '';

                            if (val.includes('(')) {
                                let parenIdx = val.indexOf('(');
                                mainVal = val.substring(0, parenIdx).trim();
                                bracketText = val.substring(parenIdx).trim();
                            }

                            let num = (mainVal === 'MAX' || mainVal.includes('∞')) ? '100' : mainVal.replace(/[^0-9]/g, '');

                            statusHtml += `<div><div style="display: flex; justify-content: space-between; align-items: flex-end; font-size: 11px; color: ${cMuted}; margin-bottom: 6px;"><span style="margin-bottom: 2px;">💕 호감도</span><div style="text-align: right;"><div style="color: #E598A6; font-weight: bold; font-size: 12px;">${mainVal}</div>${bracketText ? `<div style="font-size: 10.5px; color: ${cMuted}; margin-top: 3px; font-weight: normal; word-break: break-all;">${bracketText}</div>` : ''}</div></div><div style="background-color: ${cProgressBar}; height: 4px; border-radius: 2px; overflow: hidden;"><div style="width: ${num}%; height: 100%; background-color: #FFB6C1;"></div></div></div>`;
                        }

                        statusHtml += `</div>`;
                    }

                    if (sData.nsfw || sData.tmi) {
                        let gridCols = (sData.nsfw && sData.tmi) ? '110px 1fr' : '1fr';
                        statusHtml += `<div style="display: grid; grid-template-columns: ${gridCols}; gap: 8px; margin-bottom: 10px;">`;

                        if (sData.nsfw) {
                            statusHtml += `<div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; padding: 8px 10px; border-radius: 4px;"><div style="font-size: 11px; color: ${cMuted}; margin-bottom: 2px;">❤️‍🔥 NSFW COUNT</div><div style="font-size: 12px; color: ${cMainText};">${sData.nsfw}</div></div>`;
                        }

                        if (sData.tmi) {
                            statusHtml += `<div style="background-color: ${cBoxBg}; border: 1px solid ${cBoxBorder}; padding: 8px 10px; border-radius: 4px;"><div style="font-size: 11px; color: ${cMuted}; margin-bottom: 2px;">🔫 TMI</div><div style="font-size: 12px; color: ${cMainText}; line-height: 1.4;">${sData.tmi}</div></div>`;
                        }

                        statusHtml += `</div>`;
                    }

                    if (sData.interview || sData.relation) {
                        statusHtml += `<div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 10px;">`;

                        if (sData.interview) {
                            let ivText = sData.interview
                                .replace(/^(PC에 대한 랜덤 인터뷰|랜덤 인터뷰|인터뷰)/i, '')
                                .replace(/^[|\s:]+/, '');

                            ivText = ivText.replace(/\s*(A\.)/g, '<br><br>$1').replace(/^(<br>)+/, '');

                            statusHtml += `<div style="background-color: ${isDarkMode ? '#1e293b' : '#f8fafc'}; border: 1px solid ${isDarkMode ? '#334155' : '#e2e8f0'}; padding: 10px 12px; border-radius: 4px; border-left: 3px solid ${isDarkMode ? '#475569' : '#94a3b8'};"><div style="font-size: 11px; color: ${isDarkMode ? '#94a3b8' : '#64748b'}; margin-bottom: 4px; font-weight: bold;">📰 INTERVIEW</div><div style="font-size: 12px; color: ${isDarkMode ? '#e2e8f0' : '#334155'}; line-height: 1.5; font-style: italic;">${ivText}</div></div>`;
                        }

                        if (sData.relation) {
                            let relText = sData.relation
                                .replace(/^(뱅이 생각하는 PC와의 관계|뱅이 생각하는 관계|PC와의 관계|관계)/i, '')
                                .replace(/^[|\s:]+/, '');

                            statusHtml += `<div style="background-color: ${isDarkMode ? '#4c0519' : '#fff0f2'}; border: 1px solid ${isDarkMode ? '#881337' : '#ffe4e6'}; padding: 10px 12px; border-radius: 4px; border-left: 3px solid ${isDarkMode ? '#e11d48' : '#fecdd3'};"><div style="font-size: 11px; color: ${isDarkMode ? '#fda4af' : '#e11d48'}; margin-bottom: 4px; font-weight: bold;">💘</div><div style="font-size: 12px; color: ${isDarkMode ? '#ffe4e6' : '#4c0519'}; line-height: 1.5;">${relText}</div></div>`;
                        }

                        statusHtml += `</div>`;
                    }

                    if (sData.doodle) {
                        statusHtml += `<div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid ${cBoxBorder}; text-align: center; width: 100%;"><span style="font-size: 12px; color: ${cMuted}; display: inline-block;">${sData.doodle}</span></div>`;
                    }

                    statusHtml += `</div>\n`;
                    htmlStr = statusHtml;
                }
            } else if (block.type === 'narration') {
                // [수정] 문단 전체를 감싼 _만 제거.
                // 기울임 여부는 기존 narrItalic 설정으로만 결정.
                const narrationContent = stripNarrationParagraphUnderscores(block.content)
                    .split('\n')
                    .map(line => applyTextStyles(line))
                    .join('<br>');

                htmlStr = `<div id="preview-block-${index}" data-type="narration" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: ${mt} 0 0; padding: 5px 0; font-style: ${narrItalic}; text-align: left;">${narrationContent}</div>\n`;
            } else if (block.type === 'thought') {
                htmlStr = `<div id="preview-block-${index}" data-type="thought" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: ${mt} 0 0; padding: 5px 0; color: ${isDarkMode ? '#8e8e93' : '#8e8e93'}; font-style: italic; text-align: left;">${divContent}</div>\n`;
            } else if (block.type === 'dday') {
                htmlStr = `<div id="preview-block-${index}" data-type="dday" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: 20px 0; text-align: left; padding: 0;"><span style="font-size: 13px; color: ${cMuted}; font-weight: 600;"> ${applyTextStyles(block.content)}</span></div>\n`;
            } else if (block.type === 'postit') {
                let isEven = consecutivePostitCount % 2 === 0;
                let bgStr = isDarkMode ? (isEven ? '#333333' : '#2A2A2A') : (isEven ? '#F4F4F6' : '#FAFAFA');
                let borderStr = isDarkMode ? '#555555' : (isEven ? '#D1D1D6' : '#E5E5EA');
                let textStr = isDarkMode ? '#dddddd' : '#333333';
                let rotStr = isEven ? 'rotate(1.2deg)' : 'rotate(-1.5deg)';
                let zIdxStr = isEven ? 'z-index: 2;' : '';
                let shadowStr = isDarkMode ? 'box-shadow: 2px 3px 8px rgba(0,0,0,0.3);' : (isEven ? 'box-shadow: 3px 4px 10px rgba(0,0,0,0.05);' : 'box-shadow: 2px 3px 8px rgba(0,0,0,0.04);');
                let tapeBg = isEven ? 'rgba(211, 211, 218, 0.5)' : 'rgba(229, 229, 234, 0.6)';

                if (isDarkMode) tapeBg = isEven ? 'rgba(80, 80, 85, 0.5)' : 'rgba(100, 100, 105, 0.6)';

                let tapeRot = isEven ? 'rotate(-3deg)' : 'rotate(1deg)';
                let tapePos = isEven ? 'left: 45%; top: -10px; width: 75px; height: 20px;' : 'left: 50%; top: -12px; width: 70px; height: 22px;';

                htmlStr = `<div id="preview-block-${index}" data-type="postit" onclick="focusAndScrollBlock(${index}, true)" style="margin: 25px auto 40px; max-width: 450px; background: ${bgStr}; color: ${textStr}; padding: 24px 24px 20px; ${shadowStr} border-radius: 1px; transform: ${rotStr}; position: relative; border-top: 1px solid ${borderStr}; word-break: break-all; ${zIdxStr}"><div style="position: absolute; ${tapePos} transform: translateX(-50%) ${tapeRot}; background: ${tapeBg}; border-left: 1px dashed rgba(0,0,0,0.05); border-right: 1px dashed rgba(0,0,0,0.05); pointer-events: none;"></div><div class="postit-scroll" style="line-height: 1.7; font-size: 14px;">${divContent}</div></div>\n`;
            } else if (block.type === 'polaroid') {
                let isEvenPol = consecutivePolaroidCount % 2 === 0;
                let bgStr = isDarkMode ? '#242424' : '#FFFFFF';
                let borderStr = isDarkMode ? '#444444' : '#E5E5EA';
                let imgBgStr = isDarkMode ? '#111111' : '#F2F2F7';
                let dateColor = isDarkMode ? '#888888' : '#AFAFB4';
                let capColor = isDarkMode ? '#eeeeee' : '#1C1C1E';
                let tapeBg = isDarkMode ? 'rgba(80, 80, 85, 0.5)' : 'rgba(235, 235, 240, 0.7)';
                let rotStr = isEvenPol ? 'rotate(-1.8deg)' : 'rotate(1.5deg)';
                let tapeRot = isEvenPol ? 'rotate(2deg)' : 'rotate(-2deg)';
                let tapePos = isEvenPol ? 'left: 48%;' : 'left: 50%;';
                let imgSrc = block.content || 'https://via.placeholder.com/380x380?text=Polaroid+Image';
                let pDate = applyTextStyles(block.polaroidDate || '');
                let pCap = applyTextStyles(block.polaroidCaption || '');
                let captionHtml = '';

                if (pDate || pCap) {
                    captionHtml = `<div style="display: flex; flex-direction: column; gap: 5px; padding: 2px 4px 0;">${pDate ? `<div style="font-size: 11px; color: ${dateColor}; font-weight: 600; letter-spacing: 0.02em;">${pDate}</div>` : ''}${pCap ? `<div style="font-size: 13px; color: ${capColor}; line-height: 1.5; font-style: italic; word-break: break-all;">${pCap}</div>` : ''}</div>`;
                }

                htmlStr = `<div id="preview-block-${index}" data-type="polaroid" onclick="focusAndScrollBlock(${index}, true)" style="margin: 45px auto 25px; max-width: 380px; background: ${bgStr}; border: 1px solid ${borderStr}; box-shadow: 0 4px 12px rgba(0,0,0,0.04); padding: 16px 16px 24px 16px; border-radius: 1px; display: flex; flex-direction: column; gap: 14px; transform: ${rotStr}; position: relative;"><div style="position: absolute; top: -10px; ${tapePos} transform: translateX(-50%) ${tapeRot}; width: 80px; height: 20px; background: ${tapeBg}; border-left: 1px dashed rgba(0,0,0,0.04); border-right: 1px dashed rgba(0,0,0,0.04); pointer-events: none;"></div><div style="width: 100%; overflow: hidden; background-color: ${imgBgStr}; display: flex; justify-content: center; align-items: center;"><img src="${imgSrc}" style="width: 100%; height: auto; display: block; object-fit: contain;" alt="Polaroid Photo"></div>${captionHtml}</div>\n`;
            } else if (block.type === 'image') {
                htmlStr = `<div id="preview-block-${index}" data-type="image" onclick="focusAndScrollBlock(${index}, true)" style="width: 100%; margin: 15px 0; text-align: center;"><img src="${block.content}" style="max-width: 100%; width: auto; height: auto; display: inline-block; border-radius: 8px;" alt="image"></div>\n`;
            } else if (block.type === 'html') {
                // [수정] Apogee 상태창 위에만 30px 여백.
                // 외부 래퍼의 padding이므로 미리보기와 최종 HTML에 동일하게 적용되고,
                // 본문 저장/불러오기 시 상태창 내부에 중복으로 쌓이지 않음.
                const apogeeSpacing = isApogeeHtmlContent(block.content)
                    ? ' style="width: 100%; padding-top: 30px;padding-bottom: 35px;"'
                    : '';

                htmlStr = `<div id="preview-block-${index}" data-type="html" onclick="focusAndScrollBlock(${index}, true)"${apogeeSpacing}>${block.content}</div>\n`;
            }
        }

        innerContent += htmlStr;

        if (curr !== 'empty' && curr !== 'bgm' && curr !== 'html' && curr !== 'divider') {
            prevValidType = curr;

            if (curr === 'custom') {
                lastCustomTextColor = block.customTextColor;
                lastCustomName = block.customName;
            }
        }
    });

    if (hasBgm) {
        innerContent += `
<iframe id="bgmPlayerFrame" src="https://loading-lovebullets.naru.pub/editor/bgm.html" style="position: fixed; bottom: 20px; right: 20px; width: 32px; height: 32px; border: none; z-index: 9999; background: transparent; transition: 0.3s;" allow="autoplay"></iframe>
<script>
window.addEventListener('message', function(e) {
    var frame = document.getElementById('bgmPlayerFrame');
    if (!frame) return;
    if (e.data.action === 'minimize') {
        frame.style.width = '32px';
        frame.style.height = '32px';
    } else if (e.data.action === 'expand') {
        frame.style.width = '240px';
        frame.style.height = '140px';
    }
});
function playBGM(videoId, title) {
    var frame = document.getElementById('bgmPlayerFrame');
    if (frame) {
        frame.contentWindow.postMessage({ action: 'playBGM', videoId: videoId, title: title }, '*');
    }
}
function stopBGM() {
    var frame = document.getElementById('bgmPlayerFrame');
    if (frame) {
        frame.src = frame.src;
    }
}
<\/script>\n`;
    }

    let globalStyle = `
<style>
/* 폰트 및 전체 스타일 일괄 설정 */
@import url('https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;600&display=swap');
@import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;600&display=swap');
@import url('https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css');
body {
    background-color: ${wrapperBgColor} !important;
    color: ${narrColor};
}
.tistory-post-wrapper {
    font-family: ${currentFontFamily};
    font-size: ${currentFontSize}px;
    line-height: ${currentLineHeight};
    letter-spacing: ${currentLetterSpacing}em;
    word-break: ${currentWordBreak};
    overflow-wrap: ${currentWordBreak === 'break-all' ? 'anywhere' : 'break-word'};
    padding: 0 ${padX}px;
    box-sizing: border-box;
    max-width: 600px;
    margin: 0 auto;
    background-color: ${wrapperBgColor};
    color: ${narrColor};
}
.tistory-post-wrapper * { box-sizing: border-box; }
.tistory-post-wrapper img {
    max-width: 100% !important;
    height: auto !important;
}
.tistory-post-wrapper .av img {
    border-radius: inherit !important;
    width: 100% !important;
    height: 100% !important;
    object-fit: cover !important;
    display: block !important;
    margin: 0 !important;
}
.postit-scroll {
    max-height: 350px;
    overflow-y: auto;
    overflow-x: hidden;
    padding-right: 8px;
}
.postit-scroll::-webkit-scrollbar { width: 5px; }
.postit-scroll::-webkit-scrollbar-track { background: transparent; }
.postit-scroll::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.15); border-radius: 4px; }
</style>
`;

    let previewWrapperStyle = (outputVersion === 1)
        ? `style="padding-top: ${padTop}px; padding-bottom: ${padBottom}px;"`
        : '';

    let previewHtml = globalStyle + `<div class="tistory-post-wrapper"${previewWrapperStyle}>\n` + innerContent + `</div>\n`;

    let cleanInnerContent = innerContent
        .replace(/<div id="preview-block-\d+" data-type="empty"[^>]*>.*?<\/div>\n?/g, '<div style="height: 30px;"></div>\n')
        .replace(/ id="preview-block-\d+"/g, '')
        .replace(/ onclick="focusAndScrollBlock\(\d+, true\)"/g, '');

    let finalHtml = '';

    if (outputVersion === 1) {
        finalHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>🐇</title>
<style>
    body { margin: 0; padding: 0; background-color: ${wrapperBgColor}; color: ${narrColor}; overflow-x: hidden; }
    #content-wrapper { padding-top: ${padTop}px; padding-bottom: ${padBottom}px; }
</style>
</head>
<body>
${globalStyle}
<div id="content-wrapper" class="tistory-post-wrapper">
${cleanInnerContent}
</div>
</body>
</html>`;
    } else {
        finalHtml = globalStyle + `<div class="tistory-post-wrapper">\n${cleanInnerContent}\n</div>`;
    }

    if (!skipPreviewUpdate) {
        document.getElementById('htmlPreview').innerHTML = previewHtml;
    }

    document.getElementById('finalHtmlCode').value = finalHtml;
}

// =========================================================================
// HTML 불러오기
// =========================================================================

function importFromHtml() {
    const htmlText = document.getElementById('finalHtmlCode').value;

    if (!htmlText.trim()) {
        showToast('불러올 HTML 코드를 입력해주세요.');
        return;
    }

    const styleMatch = htmlText.match(/\.tistory-post-wrapper\s*\{\s*([^}]+)\}/);

    if (styleMatch) {
        const styleRules = styleMatch[1];
        const fontMatch = styleRules.match(/font-family:\s*([^;]+);/);

        if (fontMatch) {
            currentFontFamily = fontMatch[1].trim();
            const fontSelect = document.getElementById('fontSelect');
            if (fontSelect) fontSelect.value = currentFontFamily;
            document.body.style.fontFamily = currentFontFamily;
        }

        const sizeMatch = styleRules.match(/font-size:\s*(\d+)px;/);
        if (sizeMatch) {
            currentFontSize = parseInt(sizeMatch[1], 10);
            const sizeDisplay = document.getElementById('fontSizeDisplay');
            if (sizeDisplay) sizeDisplay.innerText = currentFontSize + 'px';
        }

        const lhMatch = styleRules.match(/line-height:\s*([\d.]+);/);
        if (lhMatch) {
            currentLineHeight = parseFloat(lhMatch[1]);
            const lhInput = document.querySelector('input[oninput*="lineHeight"]');
            const lhVal = document.getElementById('lineHeightVal');

            if (lhInput) lhInput.value = currentLineHeight;
            if (lhVal) lhVal.innerText = currentLineHeight;
        }

        const lsMatch = styleRules.match(/letter-spacing:\s*([-\d.]+)em;/);
        if (lsMatch) {
            currentLetterSpacing = parseFloat(lsMatch[1]);
            const lsInput = document.querySelector('input[oninput*="letterSpacing"]');
            const lsVal = document.getElementById('letterSpacingVal');

            if (lsInput) lsInput.value = currentLetterSpacing;
            if (lsVal) lsVal.innerText = currentLetterSpacing + 'em';
        }

        const isV1Html = /id=["']content-wrapper["']/.test(htmlText);
        const padMatch = styleRules.match(/(?:^|[;\s])padding:\s*([^;]+);/);

        if (padMatch) {
            const pv = parsePaddingShorthand(padMatch[1]);
            if (pv) layoutPad[isV1Html ? 1 : 2].x = pv.right;
        }

        if (isV1Html) {
            const cwMatch = htmlText.match(/#content-wrapper\s*\{([^}]*)\}/);

            if (cwMatch) {
                const topM = cwMatch[1].match(/padding-top:\s*([^;]+);?/);
                const botM = cwMatch[1].match(/padding-bottom:\s*([^;]+);?/);
                const tv = topM ? parsePxValue(topM[1]) : null;
                const bv = botM ? parsePxValue(botM[1]) : null;

                if (tv !== null) layoutPad[1].top = tv;
                if (bv !== null) layoutPad[1].bottom = bv;
            }
        }

        const bgMatch = styleRules.match(/background-color:\s*(#[0-9A-Fa-f]{6});/i);
        if (bgMatch) {
            const bgColorEl = document.getElementById('customBgColor');
            const bgColorPickerEl = document.getElementById('customBgColorPicker');
            const bgToggleEl = document.getElementById('customBgToggle');

            if (bgColorEl) bgColorEl.value = bgMatch[1].toUpperCase();
            if (bgColorPickerEl) bgColorPickerEl.value = bgMatch[1].toUpperCase();
            if (bgToggleEl) bgToggleEl.checked = true;
            bgColorUserEdited = true;
        }

        // [수정] background-color를 나레이션 color로 잘못 읽지 않도록 속성 경계 지정.
        // 투톤 원문의 narrColor 복원에도 사용됨.
        const colorMatch = styleRules.match(/(?:^|;)\s*color:\s*(#[0-9A-Fa-f]{6});/i);
        if (colorMatch) {
            const narrColorEl = document.getElementById('narrColor');
            const narrColorPickerEl = document.getElementById('narrColorPicker');

            if (narrColorEl) narrColorEl.value = colorMatch[1].toUpperCase();
            if (narrColorPickerEl) narrColorPickerEl.value = colorMatch[1].toUpperCase();
        }
    }

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = htmlText;

    let container =
        tempDiv.querySelector('#content-wrapper') ||
        tempDiv.querySelector('.tistory-post-wrapper') ||
        tempDiv.querySelector('body') ||
        tempDiv;

    const newBlocks = [];
    let foundJavier = false;
    let foundInes = false;
    let foundMob = false;
    let foundNarr = false;

    function rgbToHex(rgb) {
        if (!rgb) return '';
        if (rgb.startsWith('#')) return rgb.toUpperCase();

        let match = rgb.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) return rgb;

        return "#" + (1 << 24 | match[1] << 16 | match[2] << 8 | match[3]).toString(16).slice(1).toUpperCase();
    }

    Array.from(container.children).forEach(child => {
        if (['STYLE', 'SCRIPT', 'IFRAME', 'LINK', 'META', 'TITLE'].includes(child.tagName)) return;

        let type = child.getAttribute('data-type');
        let content = '';
        let customTextColor = '#8e8e93';
        let customBgColor = '#E2E8F0';
        let customName = '';
        let customProfileUrl = '';
        let bgmTitle = '';
        let bgmUrl = '';
        let polaroidDate = '';
        let polaroidCaption = '';
        let outerHtml = child.outerHTML;
        let innerTextClean = (child.textContent || "").replace(/\s+/g, '');

        if (!type) {
            if (outerHtml.includes('playBGM')) {
                type = 'bgm';
            } else if (outerHtml.includes('max-width: 500px') && (outerHtml.includes('#fdfdfd') || outerHtml.includes('상태창') || outerHtml.includes('INNER THOUGHT') || outerHtml.includes('#242424'))) {
                type = 'status';
            } else if (child.style.fontStyle === 'italic' && (child.style.color === 'rgb(119, 119, 119)' || child.style.color === 'rgb(142, 142, 147)')) {
                type = 'thought';
            } else if (child.style.color === 'rgb(255, 176, 124)' || child.style.color === 'rgb(217, 107, 39)') {
                type = 'javier';
            } else if (child.style.color === 'rgb(158, 197, 254)' || child.style.color === 'rgb(91, 140, 224)') {
                type = 'ines';
            } else if (child.querySelector('img') && !outerHtml.includes('border-radius: 50%') && !outerHtml.includes('Polaroid') && !outerHtml.includes('av')) {
                type = 'image';
            } else if (outerHtml.includes('font-weight: bold') && child.style.textAlign === 'left') {
                type = 'title';
            } else if (outerHtml.includes('color: #8e8e93') || outerHtml.includes('0.8em') || outerHtml.includes('13px')) {
                type = 'dday';
            } else if (outerHtml.includes('background-color: #333333') || outerHtml.includes('background-color: #e5e5ea') || outerHtml.includes('rotate(45deg)') || outerHtml.includes('dashed')) {
                type = 'divider';
            } else if (outerHtml.includes('data-type="postit"') || (outerHtml.includes('max-width: 450px') && outerHtml.includes('rotate(') && !outerHtml.includes('Polaroid'))) {
                type = 'postit';
            } else if (outerHtml.includes('data-type="polaroid"') || outerHtml.includes('Polaroid')) {
                type = 'polaroid';
            } else if (innerTextClean === '' && !child.querySelector('img')) {
                type = 'empty';
            } else {
                type = 'narration';
            }
        }

        if (type === 'divider') {
            let styleMatch = child.getAttribute('data-style');
            content = styleMatch || 'solid-gray';
        } else if (['javier', 'ines', 'mob', 'custom'].includes(type)) {
            let textTarget = child;
            let isBubbleMode = false;

            if (child.classList && (child.classList.contains('scroll-msg-box') || child.classList.contains('m-msg'))) {
                isBubbleMode = true;
                let bubble2Target = child.querySelector('.m-bubble');

                if (bubble2Target) {
                    textTarget = bubble2Target;

                    let nameEl = child.querySelector('.m-name');
                    if (nameEl) customName = nameEl.textContent.trim();

                    let imgEl = child.querySelector('.av img');
                    if (imgEl) customProfileUrl = imgEl.src;

                    customBgColor = rgbToHex(bubble2Target.style.backgroundColor) || '#E2E8F0';
                } else if (child.children.length > 1) {
                    textTarget = child.children[1];

                    let imgEl = child.querySelector('img');
                    if (imgEl) customProfileUrl = imgEl.src;

                    customBgColor = rgbToHex(textTarget.style.backgroundColor) || '#E2E8F0';
                }
            }

            const tone = !isBubbleMode ? findNovelToneElements(textTarget) : null;
            const restoredNovelText = tone ? readNovelToneContent(textTarget) : null;

            if (restoredNovelText !== null) {
                content = restoredNovelText.trim();
            } else {
                let rawHtml = textTarget.innerHTML || '';

                rawHtml = rawHtml.replace(/<div class="bubble-tail"[^>]*>.*?<\/div>/gi, '');
                rawHtml = rawHtml
                    .replace(/<br\s*[\/]?>/gi, '\n')
                    .replace(/<div[^>]*>/gi, '\n')
                    .replace(/<\/div>/gi, '')
                    .replace(/<p[^>]*>/gi, '\n')
                    .replace(/<\/p>/gi, '')
                    .replace(/&nbsp;/gi, ' ');

                content = rawHtml.replace(/^\n+|\n+$/g, '').trim();
            }

            // [수정] 투톤 대사는 번역 span의 색상이 캐릭터 색상.
            let textHex = rgbToHex(
                tone
                    ? tone.translation.style.color
                    : (textTarget.style.color || child.style.color)
            );

            if (!isBubbleMode && type === 'custom') {
                if (child.hasAttribute('data-custom-name')) {
                    customName = child.getAttribute('data-custom-name') || '';
                }
                if (child.hasAttribute('data-custom-bg')) {
                    customBgColor = child.getAttribute('data-custom-bg') || '#E2E8F0';
                }
                if (child.hasAttribute('data-custom-profile')) {
                    customProfileUrl = child.getAttribute('data-custom-profile') || '';
                }
            }

            if (type === 'javier') {
                if (!foundJavier) {
                    if (textHex) {
                        if (isBubbleMode) {
                            let b1 = document.getElementById('javierBubbleTextColor');
                            let b2 = document.getElementById('javierBubbleTextColorPicker');
                            let bg1 = document.getElementById('javierBgColor');
                            let bg2 = document.getElementById('javierBgColorPicker');

                            if (b1) b1.value = textHex;
                            if (b2) b2.value = textHex;
                            if (customBgColor) {
                                if (bg1) bg1.value = customBgColor;
                                if (bg2) bg2.value = customBgColor;
                            }
                        } else {
                            let m1 = document.getElementById('javierTextColor');
                            let m2 = document.getElementById('javierTextColorPicker');

                            if (m1) m1.value = textHex;
                            if (m2) m2.value = textHex;
                        }
                    }

                    if (customName) {
                        let el = document.getElementById('javierName');
                        if (el) el.value = customName;
                    }

                    if (customProfileUrl) {
                        let el = document.getElementById('javierProfileUrl');
                        if (el) el.value = customProfileUrl;
                    }

                    foundJavier = true;
                }
            } else if (type === 'ines') {
                if (!foundInes) {
                    if (textHex) {
                        if (isBubbleMode) {
                            let b1 = document.getElementById('inesBubbleTextColor');
                            let b2 = document.getElementById('inesBubbleTextColorPicker');
                            let bg1 = document.getElementById('inesBgColor');
                            let bg2 = document.getElementById('inesBgColorPicker');

                            if (b1) b1.value = textHex;
                            if (b2) b2.value = textHex;
                            if (customBgColor) {
                                if (bg1) bg1.value = customBgColor;
                                if (bg2) bg2.value = customBgColor;
                            }
                        } else {
                            let p1 = document.getElementById('inesTextColor');
                            let p2 = document.getElementById('inesTextColorPicker');

                            if (p1) p1.value = textHex;
                            if (p2) p2.value = textHex;
                        }
                    }

                    if (customName) {
                        let el = document.getElementById('inesName');
                        if (el) el.value = customName;
                    }

                    if (customProfileUrl) {
                        let el = document.getElementById('inesProfileUrl');
                        if (el) el.value = customProfileUrl;
                    }

                    foundInes = true;
                }
            } else if (type === 'mob') {
                if (!foundMob) {
                    if (textHex) {
                        if (isBubbleMode) {
                            let b1 = document.getElementById('mobBubbleTextColor');
                            let b2 = document.getElementById('mobBubbleTextColorPicker');
                            let bg1 = document.getElementById('mobBgColor');
                            let bg2 = document.getElementById('mobBgColorPicker');

                            if (b1) b1.value = textHex;
                            if (b2) b2.value = textHex;
                            if (customBgColor) {
                                if (bg1) bg1.value = customBgColor;
                                if (bg2) bg2.value = customBgColor;
                            }
                        } else {
                            let m1 = document.getElementById('mobTextColor');
                            let m2 = document.getElementById('mobTextColorPicker');

                            if (m1) m1.value = textHex;
                            if (m2) m2.value = textHex;
                        }
                    }

                    if (customName) {
                        let el = document.getElementById('mobName');
                        if (el) el.value = customName;
                    }

                    if (customProfileUrl) {
                        let el = document.getElementById('mobProfileUrl');
                        if (el) el.value = customProfileUrl;
                    }

                    foundMob = true;
                }
            } else if (type === 'custom') {
                customTextColor = textHex || '#8e8e93';
            }
        } else if (type === 'thought') {
            let rawHtml = child.innerHTML
                .replace(/<br\s*[\/]?>/gi, '\n')
                .replace(/<div[^>]*>/gi, '\n')
                .replace(/<\/div>/gi, '')
                .replace(/<p[^>]*>/gi, '\n')
                .replace(/<\/p>/gi, '')
                .replace(/&nbsp;/gi, ' ');

            content = rawHtml.replace(/^\n+|\n+$/g, '');
        } else if (type === 'title') {
            let rawHtml = child.innerHTML
                .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
                .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*');

            let tDiv = document.createElement('div');
            tDiv.innerHTML = rawHtml;
            content = (tDiv.textContent || tDiv.innerText || "").trim();
        } else if (type === 'postit') {
            const txtDiv = child.querySelectorAll('div')[1];

            if (txtDiv) {
                let rawHtml = txtDiv.innerHTML.replace(/<br\s*[\/]?>/gi, '\n');
                content = rawHtml.replace(/^\n+|\n+$/g, '').replace(/<[^>]*>?/gm, '');
            }
        } else if (type === 'polaroid') {
            const img = child.querySelector('img');
            if (img) content = img.src;

            const textContainer = child.children[2];
            if (textContainer) {
                const txtDivs = textContainer.querySelectorAll('div');

                if (txtDivs.length >= 2) {
                    polaroidDate = txtDivs[0].textContent || '';
                    polaroidCaption = txtDivs[1].textContent || '';
                }
            }
        } else if (type === 'narration') {
            let rawHtml = child.innerHTML
                .replace(/<br\s*[\/]?>/gi, '\n')
                .replace(/<div[^>]*>/gi, '\n')
                .replace(/<\/div>/gi, '')
                .replace(/<p[^>]*>/gi, '\n')
                .replace(/<\/p>/gi, '')
                .replace(/&nbsp;/gi, ' ');

            content = rawHtml.replace(/^\n+|\n+$/g, '');

            if (!foundNarr) {
                let nColor = rgbToHex(child.style.color);

                if (nColor) {
                    let n1 = document.getElementById('narrColor');
                    let n2 = document.getElementById('narrColorPicker');

                    if (n1) n1.value = nColor;
                    if (n2) n2.value = nColor;
                }

                let italicCheck = document.getElementById('narrItalic');
                if (italicCheck) italicCheck.checked = child.style.fontStyle === 'italic';

                foundNarr = true;
            }
        } else if (type === 'dday') {
            let rawHtml = child.innerHTML
                .replace(/<strong[^>]*>(.*?)<\/strong>/gi, '**$1**')
                .replace(/<em[^>]*>(.*?)<\/em>/gi, '*$1*');

            let tDiv = document.createElement('div');
            tDiv.innerHTML = rawHtml;
            content = (tDiv.textContent || tDiv.innerText || "").trim();
        } else if (type === 'status' || type === 'html') {
            content = child.innerHTML.trim();
        } else if (type === 'bgm') {
            const titleSpan = child.querySelector('span[style*="max-width: 120px"]');
            if (titleSpan) bgmTitle = titleSpan.textContent.trim();

            const playDiv = child.querySelector('div[onclick*="playBGM"]');
            if (playDiv) {
                const match = playDiv.getAttribute('onclick').match(/playBGM\('([^']+)'/);
                if (match) bgmUrl = 'https://youtu.be/' + match[1];
            }
        } else if (type === 'image') {
            const img = child.querySelector('img');
            if (img) content = img.src;
        } else if (type === 'empty') {
            content = '';
        }

        if (type === 'narration' && !content) type = 'empty';

        newBlocks.push({
            type: type,
            content: content || '',
            customTextColor: customTextColor,
            customBgColor: customBgColor,
            customName: customName,
            customProfileUrl: customProfileUrl,
            bgmTitle: bgmTitle,
            bgmUrl: bgmUrl,
            polaroidDate: polaroidDate,
            polaroidCaption: polaroidCaption
        });
    });

    if (newBlocks.length > 0) {
        blocks = newBlocks;
        if (typeof renderEditor === 'function') renderEditor();
        saveState();
    } else {
        showToast('유효한 블록이 없습니다. 코드를 확인해주세요.');
    }
}

function copyHtml() {
    const code = document.getElementById('finalHtmlCode');

    if (code) {
        code.select();
        document.execCommand('copy');
        showToast('최종 HTML이 복사되었습니다!');
    }
}

// =========================================================================
// 초기화
// =========================================================================

document.addEventListener("DOMContentLoaded", function() {
    setupColorPicker('javierTextColorPicker', 'javierTextColor');
    setupColorPicker('javierBubbleTextColorPicker', 'javierBubbleTextColor');
    setupColorPicker('javierBgColorPicker', 'javierBgColor');

    setupColorPicker('inesTextColorPicker', 'inesTextColor');
    setupColorPicker('inesBubbleTextColorPicker', 'inesBubbleTextColor');
    setupColorPicker('inesBgColorPicker', 'inesBgColor');

    setupColorPicker('mobTextColorPicker', 'mobTextColor');
    setupColorPicker('mobBubbleTextColorPicker', 'mobBubbleTextColor');
    setupColorPicker('mobBgColorPicker', 'mobBgColor');

    setupColorPicker('narrColorPicker', 'narrColor');
    setupColorPicker('highlightColorPicker', 'highlightColor');
    setupColorPicker('customBgColorPicker', 'customBgColor');

    (function initDefaultBgColor() {
        const bgColorEl = document.getElementById('customBgColor');
        const bgColorPickerEl = document.getElementById('customBgColorPicker');
        if (!bgColorEl) return;

        const cur = (bgColorEl.value || '').trim().toUpperCase();

        if (cur === '' || cur === '#FAFAFA') {
            const defaultBg = (typeof isDarkMode !== 'undefined' && isDarkMode)
                ? DEFAULT_BG_DARK
                : DEFAULT_BG_LIGHT;

            bgColorEl.value = defaultBg;
            if (bgColorPickerEl) bgColorPickerEl.value = defaultBg;
        }
    })();

    initLayoutPadUI();
    initBgToggleVersionWatcher();

    ['customBgColor', 'customBgColorPicker'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => {
                bgColorUserEdited = true;
            });
        }
    });

    const inputsToSync = [
        'javierTextColor',
        'javierBubbleTextColor',
        'javierBgColor',
        'javierName',
        'javierProfileUrl',
        'inesTextColor',
        'inesBubbleTextColor',
        'inesBgColor',
        'inesName',
        'inesProfileUrl',
        'mobTextColor',
        'mobBubbleTextColor',
        'mobBgColor',
        'mobName',
        'mobProfileUrl',
        'narrColor',
        'highlightColor',
        'customBgColor'
    ];

    inputsToSync.forEach(id => {
        let el = document.getElementById(id);

        if (el) {
            el.addEventListener('input', () => {
                if (typeof updateOutput === 'function') updateOutput();
            });
        }
    });

    let elNarrItalic = document.getElementById('narrItalic');
    if (elNarrItalic) {
        elNarrItalic.addEventListener('change', () => {
            if (typeof updateOutput === 'function') updateOutput();
        });
    }

    let elCustomBgToggle = document.getElementById('customBgToggle');
    if (elCustomBgToggle) {
        elCustomBgToggle.addEventListener('change', () => {
            if (typeof updateOutput === 'function') updateOutput();
        });
    }
}); 