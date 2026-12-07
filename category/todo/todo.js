/* ==========================================================================
   토끼굴 Todo 전용 Javascript 엔진 (계획일/완료일 분리 및 즉시완료 기능 추가)
   ========================================================================== */

(function() {
    if (typeof window.ghdb === 'undefined') {
        alert("🚨 Supabase 라이브러리를 불러오지 못했습니다. index.html 하단의 script 태그를 확인해주세요.");
        return;
    }

    var SUPABASE_URL = 'https://ofhadtlrsccipnvdohqh.supabase.co';
    var SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9maGFkdGxyc2NjaXBudmRvaHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3NTMzODksImV4cCI6MjA5NzMyOTM4OX0.bNdMzGKMCimJtRdtluzaecIM0ZYvBx72-XQdD3WFCv0';
    var supabase = window.ghdb.createClient(SUPABASE_URL);

    const colors = ['gray', 'red', 'orange', 'yellow', 'green', 'mint', 'blue', 'navy', 'purple', 'pink'];
    
    let todosData = []; 
    let currentDate = new Date();
    let selectedDate = new Date();
    
    let statsDate = new Date();
    let currentStatsCategory = null;
    let statsSelectedDateStr = getFormatDate(new Date()); 
    let currentSubtasks = [];

    async function fetchTodos() {
        const { data, error } = await supabase.from('todos').select('*').order('created_at', { ascending: true });
        if (error) {
            console.error("데이터 로드 실패:", error);
            alert("🚨 DB 데이터 불러오기 실패: " + error.message);
        } else if (data) {
            todosData = data;
            refreshAllViews();
        }
    }

    window.showTodoYMPicker = function(type) {
        $(`#${type}-month-display`).hide();
        $(`#${type}-ym-picker`).show().focus();
    };

    window.handleTodoYMChange = function(type) {
        const val = $(`#${type}-ym-picker`).val();
        if(val) {
            const parts = val.split('-');
            const y = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            
            if (type === 'stats' || type === 'sd') statsDate.setFullYear(y, m, 1);
            else currentDate.setFullYear(y, m, 1);
        }
        $(`#${type}-ym-picker`).hide();
        $(`#${type}-month-display`).show();
        refreshAllViews();
    };

    window.togglePalette = function(type, e) {
        const ev = e || window.event;
        if(ev) ev.stopPropagation(); 
        
        const palette = $(`#${type}-color-palette`);
        const currentVal = $(`#${type}-color-val`).val();
        if (palette.is(':visible')) { palette.hide(); return; }
        
        $('.color-palette').hide();
        palette.empty();
        colors.forEach(color => {
            const isSelected = color === currentVal;
            const iconClass = color === 'gray' ? 'xi-heart-o' : 'xi-heart';
            palette.append(`
                <button style="color: var(--cat-${color}); opacity: ${isSelected ? '1' : '0.5'};" 
                        onclick="selectColor('${color}', '${type}', event)">
                    <i class="${iconClass}"></i>
                </button>
            `);
        });
        palette.css('display', 'flex');
    };

    window.selectColor = function(color, type, e) {
        const ev = e || window.event;
        if(ev) ev.stopPropagation();
        
        $(`#${type}-color-val`).val(color);
        const iconClass = color === 'gray' ? 'xi-heart-o' : 'xi-heart';
        $(`#${type}-color-btn`).html(`<i class="${iconClass}"></i>`).css('color', `var(--cat-${color})`);
        if (type === 'dm') renderSubtasksUI();
        $(`#${type}-color-palette`).hide();
    };

    $(document).on('click', function(e) {
        if (!$(e.target).closest('#qa-color-btn, #qa-color-palette, #dm-color-btn, #dm-color-palette').length) {
            $('.color-palette').hide();
        }
    });

    window.switchTab = function(tabName, btn) {
        $('.todo-tab-content').removeClass('active');
        $(`#todo-tab-${tabName}`).addClass('active');
        $('.nav-btn').removeClass('active');
        $(btn).addClass('active');
        refreshAllViews();
    };

    function getFormatDate(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function createTodoHTML(todo, isExpanded = false) {
        const compClass = todo.is_completed ? 'completed' : '';
        const colorHex = `var(--cat-${todo.category})`;
        
        const todayStr = getFormatDate(new Date());
        const isOverdue = !todo.is_completed && todo.target_date && todo.target_date < todayStr;
        const metaClass = isOverdue ? 'todo-meta overdue' : 'todo-meta';
        
        const targetStr = todo.target_date ? `<span style="font-size: 8px;">${todo.target_date.substring(5).replace('-','.')}</span>` : '';
        const boxBg = todo.is_completed ? colorHex : 'transparent';
        const toggleCheckBtn = `<div class="custom-checkbox" style="border: 1.2px solid ${colorHex}; background-color: ${boxBg};" onclick="toggleComplete(${todo.id}, this, event)"></div>`;

        let extraHtml = '';
        if (todo.subtasks && Array.isArray(todo.subtasks) && todo.subtasks.length > 0) {
            const total = todo.subtasks.length;
            const completed = todo.subtasks.filter(st => st.is_completed).length;
            const percent = (completed / total) * 100;
            
            const progressHtml = `
                <div class="todo-subtasks-progress">
                    <div class="progress-bar-bg"><div class="progress-bar-fill" style="width: ${percent}%; background: ${colorHex};"></div></div>
                    <span class="progress-text">${completed}/${total}</span>
                </div>
            `;

            if (isExpanded) {
                let subHtml = `<div class="expanded-subtasks" style="margin-top: 4px; padding-left: 2px;">`;
                todo.subtasks.forEach((st, idx) => {
                    const stBoxBg = st.is_completed ? colorHex : 'transparent';
                    const stCheckBox = `<div class="custom-checkbox" style="border: 1.2px solid ${colorHex}; background-color: ${stBoxBg}; width: 8px; height: 8px; margin-top: 1px;" onclick="toggleSubtaskInline(${todo.id}, ${idx}, event)"></div>`;
                    const stCompClass = st.is_completed ? 'completed' : '';
                    subHtml += `
                        <div class="exp-subtask-item ${stCompClass}" style="display: flex; align-items: flex-start; gap: 6px; margin-bottom: 3px;">
                            ${stCheckBox}
                            <span style="flex:1; font-size: 0.9em; color: var(--sub-color); line-height: 1.4; opacity: 0.9;" onclick="toggleSubtaskInline(${todo.id}, ${idx}, event)">${st.content}</span>
                        </div>
                    `;
                });
                subHtml += `</div>`;
                extraHtml = progressHtml + subHtml;
            } else {
                extraHtml = progressHtml;
            }
        }

        return `
            <div class="todo-item ${compClass}" onclick="openDetailedModal(${todo.id})">
                <div class="todo-item-top">
                    ${toggleCheckBtn}
                    <div class="todo-text">${todo.content}</div>
                    <div class="${metaClass}">${targetStr}</div>
                </div>
                ${extraHtml}
            </div>
        `;
    }

    window.toggleSubtaskInline = async function(todoId, subIdx, event) {
        if(event) event.stopPropagation();
        const todo = todosData.find(t => t.id == todoId);
        if (!todo || !todo.subtasks || !todo.subtasks[subIdx]) return;

        todo.subtasks[subIdx].is_completed = !todo.subtasks[subIdx].is_completed;
        const allCompleted = todo.subtasks.every(st => st.is_completed);
        
        if (allCompleted && todo.subtasks.length > 0) {
            todo.is_completed = true; 
            todo.completed_date = getFormatDate(new Date()); 
        } else if (!allCompleted && todo.is_completed) {
            todo.is_completed = false; 
            todo.completed_date = null; 
        }

        refreshAllViews();
        const { error } = await supabase.from('todos')
            .update({ subtasks: todo.subtasks, is_completed: todo.is_completed, completed_date: todo.completed_date })
            .eq('id', todoId);
        if (error) { alert("🚨 하위 할 일 업데이트 실패: " + error.message); }
    };

    function getSortedTodos(todosArray, useQuadrantSort = false) {
        return todosArray.sort((a, b) => {
            if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1;
            if (useQuadrantSort) {
                const qOrder = {1:1, 2:2, 3:3, 4:4, 0:5}; 
                if (qOrder[a.matrix_quadrant] !== qOrder[b.matrix_quadrant]) {
                    return qOrder[a.matrix_quadrant] - qOrder[b.matrix_quadrant];
                }
            }
            return (a.sort_order || 0) - (b.sort_order || 0);
        });
    }

    function renderUpcomingTimeline() {
        const container = $('#upcoming-timeline');
        container.empty();
        const todayStr = getFormatDate(new Date());

        let futureTodos = todosData.filter(t => !t.is_completed && t.target_date && t.target_date > todayStr);
        if (futureTodos.length === 0) {
            container.hide();
            return;
        }

        futureTodos.sort((a, b) => {
            if (a.target_date !== b.target_date) return a.target_date.localeCompare(b.target_date);
            if (a.category !== b.category) return colors.indexOf(a.category) - colors.indexOf(b.category);
            return (a.sort_order || 0) - (b.sort_order || 0);
        });

        container.show();
        container.append(`<div style="font-size: 10px; font-weight: 600; margin-bottom: 8px; color: var(--main-color); margin-left: 4px;"><i class="xi-calendar-list"></i> 다가오는 일정</div>`);

        let currentDateGroup = "";
        let groupContainer = null;

        futureTodos.forEach(todo => {
            if (todo.target_date !== currentDateGroup) {
                currentDateGroup = todo.target_date;
                groupContainer = $(`<div class="timeline-date-group"></div>`);
                groupContainer.append(`<div class="timeline-date-label">${currentDateGroup.substring(5).replace('-', '.')}</div>`);
                container.append(groupContainer);
            }
            groupContainer.append(createTodoHTML(todo, false));
        });
    }

    function renderMatrix() {
        $('#quad-1, #quad-2, #quad-3, #quad-4, #quad-0').empty();
        const todayStr = getFormatDate(new Date());

        let matrixTodos = todosData.filter(t => !t.target_date || t.target_date <= todayStr);
        matrixTodos = getSortedTodos(matrixTodos, false); 

        matrixTodos.forEach(todo => {
            if (todo.is_completed) return; 
            $(`#quad-${todo.matrix_quadrant}`).append(createTodoHTML(todo, false)); 
        });

        renderUpcomingTimeline();
    }

    window.changeWeek = function(dir) { currentDate.setDate(currentDate.getDate() + (dir * 7)); renderWeekly(); };

    function renderWeekly() {
        const y = currentDate.getFullYear();
        const m = currentDate.getMonth() + 1;
        $('#weekly-month-display').text(`${y}년 ${m}월`);
        $('#weekly-ym-picker').val(`${y}-${String(m).padStart(2,'0')}`);

        const strip = $('#weekly-strip');
        strip.empty();
        const startOfWeek = new Date(currentDate);
        const day = startOfWeek.getDay();
        const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1); 
        startOfWeek.setDate(diff);

        const daysKor = ['월', '화', '수', '목', '금', '토', '일'];

        for (let i = 0; i < 7; i++) {
            const d = new Date(startOfWeek);
            d.setDate(d.getDate() + i);
            const isToday = getFormatDate(d) === getFormatDate(new Date());
            const isSelected = getFormatDate(d) === getFormatDate(selectedDate);
            const colClass = `day-col ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}`;
            strip.append(`<div class="${colClass}" onclick="selectDate('${getFormatDate(d)}')"><span class="day-name">${daysKor[i]}</span><span class="day-date">${d.getDate()}</span></div>`);
        }
        
        // 검색 모드가 아닐 때만 렌더링
        if (!$('#weekly-search').val()) {
            renderDateList('weekly-list');
        }
    }

    window.selectDate = function(dateStr) { selectedDate = new Date(dateStr); refreshAllViews(); };

    function renderDateList(containerId) {
        const list = $(`#${containerId}`);
        list.empty();
        const targetStr = getFormatDate(selectedDate);
        
        let filtered = todosData.filter(t => {
            const baseDate = t.is_completed ? (t.completed_date || t.target_date) : t.target_date;
            return baseDate === targetStr;
        });

        if (filtered.length === 0) {
            list.append('<div style="width: 100%; text-align:center; color:var(--sub-color); padding: 20px 0; font-size: 8px;">할 일이 없습니다.</div>');
            return;
        }
        
        filtered = getSortedTodos(filtered, true);

        filtered.forEach(todo => {
            list.append(createTodoHTML(todo, true));
        });
    }

    window.changeMonth = function(dir) { currentDate.setMonth(currentDate.getMonth() + dir); renderCalendar(); };

    function renderCalendar() {
        const y = currentDate.getFullYear();
        const m = currentDate.getMonth() + 1;
        $('#cal-month-display').text(`${y}년 ${m}월`);
        $('#cal-ym-picker').val(`${y}-${String(m).padStart(2,'0')}`);

        const grid = $('#cal-grid');
        grid.empty();
        const daysKor = ['일', '월', '화', '수', '목', '금', '토'];
        daysKor.forEach(d => grid.append(`<div class="cal-day-name">${d}</div>`));

        const firstDay = new Date(y, m - 1, 1).getDay();
        const daysInMonth = new Date(y, m, 0).getDate();
        for (let i = 0; i < firstDay; i++) grid.append('<div></div>');

        for (let i = 1; i <= daysInMonth; i++) {
            const dStr = `${y}-${String(m).padStart(2,'0')}-${String(i).padStart(2,'0')}`;
            const isToday = dStr === getFormatDate(new Date());
            const isSelected = dStr === getFormatDate(selectedDate);
            
            const targetTodos = todosData.filter(t => t.target_date === dStr);
            let hasUncompleted = targetTodos.some(t => !t.is_completed);
            
            const actualCompletedToday = todosData.filter(t => t.is_completed && (t.completed_date || t.target_date) === dStr);
            
            let badgeHtml = '';
            if (actualCompletedToday.length > 0) {
                let colorCounts = {};
                let maxCount = 0;
                let dominantColor = 'gray';

                actualCompletedToday.forEach(t => {
                    colorCounts[t.category] = (colorCounts[t.category] || 0) + 1;
                    if (colorCounts[t.category] > maxCount) {
                        maxCount = colorCounts[t.category];
                        dominantColor = t.category;
                    }
                });
                badgeHtml = `<div style="position:absolute; bottom:-12px; font-size:7.5px; color:var(--cat-${dominantColor}); font-weight:bold;">+${actualCompletedToday.length}</div>`;
            }

            const classes = `cal-day-cell ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''} ${hasUncompleted && actualCompletedToday.length === 0 ? 'has-todo' : ''}`;
            grid.append(`<div class="${classes}" onclick="selectDate('${dStr}')">${i}${badgeHtml}</div>`);
        }
        
        // 검색 모드일 경우 하이라이트 유지, 아닐 경우 일반 리스트 렌더링
        if ($('#cal-search').val()) {
            handleCalendarSearch($('#cal-search').val().toLowerCase().trim());
        } else {
            renderDateList('cal-list');
        }
    }

    /* ==========================================================================
       🚨 [수정/추가] 강력한 글로벌 검색 기능 엔진 (정규식 파싱 및 뷰 전환)
       ========================================================================== */
       
    // 검색창 애니메이션 유지
    $(document).on('click', '.todo-search-icon', function() {
        const input = $(this).siblings('.todo-search-input');
        input.addClass('active').focus();
        $(this).css('opacity', '0.7');
    });

    $(document).on('blur', '.todo-search-input', function() {
        if($(this).val().trim() === '') {
            $(this).removeClass('active');
            $(this).siblings('.todo-search-icon').css('opacity', '0.35');
        }
    });

    // 글로벌 필터링 핵심 로직
    function filterTodosByKeyword(keyword) {
        return todosData.filter(todo => {
            // 1. /all 명령어: 모든 데이터 반환
            if (keyword === '/all') return true;
            
            // 2. /미완료 명령어: 완료되지 않은 데이터 반환
            if (keyword === '/미완료' || keyword === '/미완') return !todo.is_completed;

            // 3. 연/월 정규식 파싱 (예: "2026년", "7월", "2026년 7월", "/7월")
            const yearMatch = keyword.match(/(\d{4})년/);
            const monthMatch = keyword.match(/(\d{1,2})월/);
            
            if (yearMatch || monthMatch) {
                const dateStr = todo.target_date || todo.completed_date || ""; // 기준 날짜 추출
                if (!dateStr) return false;
                
                const [y, m, d] = dateStr.split('-');
                let isMatch = true;
                
                if (yearMatch && yearMatch[1] !== y) isMatch = false;
                if (monthMatch && monthMatch[1].padStart(2, '0') !== m) isMatch = false;
                
                if (yearMatch || monthMatch) return isMatch; 
            }

            // 4. 일반 텍스트 검색 (내용 및 하위 할일)
            const text = todo.content.toLowerCase();
            let subText = "";
            if (todo.subtasks) {
                todo.subtasks.forEach(st => subText += " " + st.content.toLowerCase());
            }
            
            return text.includes(keyword.replace('/', '')) || subText.includes(keyword.replace('/', ''));
        });
    }

    // 카테고리 색상 -> 한글 이름 변환 헬퍼 함수
    function getCategoryName(cat) {
        const names = {
            'gray': '기본', 'red': '공부', 'orange': '', 'yellow': '일상',
            'green': '기록', 'mint': '자기돌봄', 'blue': '운동', 'navy': '작업', 
            'purple': '학업', 'pink': '취미'
        };
        return names[cat] || '분류';
    }

    // [위클리 탭] 검색 렌더링 함수
    function handleWeeklySearch(keyword) {
        const list = $('#weekly-list');
        const strip = $('#weekly-strip');
        
        if (!keyword) {
            strip.removeClass('search-mode-hidden');
            renderDateList('weekly-list');
            return;
        }
        
        // 검색어 존재 시 주간 달력 숨김 처리
        strip.addClass('search-mode-hidden');
        list.empty();
        
        let filtered = filterTodosByKeyword(keyword);
        
        if (filtered.length === 0) {
            list.append('<div style="width: 100%; text-align:center; color:var(--sub-color); padding: 40px 0; font-size: 10px;">조건에 일치하는 기록이 없습니다.</div>');
            return;
        }
        
        // 최신 날짜순 정렬
        filtered.sort((a, b) => {
            const dateA = a.target_date || a.completed_date || "";
            const dateB = b.target_date || b.completed_date || "";
            return dateB.localeCompare(dateA);
        });
        
        filtered.forEach(todo => {
            const itemHtml = $(createTodoHTML(todo, false)); 
            const dateStr = todo.target_date ? todo.target_date.replace(/-/g, '.') : '기한 없음';
            const catName = getCategoryName(todo.category);
            
            // 검색 결과 전용 메타 꼬리표 부착
            const metaHtml = `
                <div class="search-result-meta">
                    <span class="search-tag-date">${dateStr}</span>
                    <span class="search-tag-category" style="background-color: var(--cat-${todo.category});">${catName}</span>
                </div>
            `;
            
            itemHtml.append(metaHtml);
            list.append(itemHtml);
        });
    }

    // [캘린더 탭] 검색 렌더링 함수 (노란 동그라미)
    function handleCalendarSearch(keyword) {
        $('.cal-day-cell').removeClass('search-highlight');
        const list = $('#cal-list');
        
        if (!keyword) {
            renderDateList('cal-list');
            return;
        }
        
        let filtered = filterTodosByKeyword(keyword);
        const matchedDates = new Set();
        
        filtered.forEach(todo => {
            if (todo.target_date) matchedDates.add(todo.target_date);
            if (todo.completed_date) matchedDates.add(todo.completed_date);
        });
        
        // 현재 달력에 노란색 하이라이트 동그라미 적용
        $('.cal-day-cell').each(function() {
            const day = $(this).text().replace(/[^0-9]/g, '');
            if (!day) return;
            
            const y = currentDate.getFullYear();
            const m = String(currentDate.getMonth() + 1).padStart(2, '0');
            const d = String(day).padStart(2, '0');
            const dStr = `${y}-${m}-${d}`;
            
            if (matchedDates.has(dStr)) {
                $(this).addClass('search-highlight');
            }
        });
        
        list.empty();
        list.append('<div style="width: 100%; text-align:center; color:var(--point-color); padding: 30px 0; font-size: 9px; font-weight: 600;"><i class="xi-search"></i> 위 달력에서 강조된 노란 동그라미를 확인하세요.</div>');
    }

    // 입력 감지 통합 라우터
    $(document).on('input', '.todo-search-input', function() {
        const keyword = $(this).val().toLowerCase().trim();
        const id = $(this).attr('id');
        
        if (id === 'weekly-search') {
            handleWeeklySearch(keyword);
        } else if (id === 'cal-search') {
            handleCalendarSearch(keyword);
        } else if (id === 'sd-search') {
            // 통계 탭 기존 검색 로직 유지
            $('#sd-list .todo-item').each(function() {
                const text = $(this).find('.todo-text').text().toLowerCase();
                let subText = "";
                $(this).find('.exp-subtask-item span').each(function() { subText += " " + $(this).text().toLowerCase(); });
                
                if(text.includes(keyword) || subText.includes(keyword)) $(this).show();
                else $(this).hide();
            });
        }
    });

    /* ========================================================================== */

    function renderStatsMain() {
        const y = statsDate.getFullYear();
        const m = statsDate.getMonth() + 1;
        $('#stats-month-display').text(`${y}년 ${m}월`);
        $('#stats-ym-picker').val(`${y}-${String(m).padStart(2,'0')}`);

        const grid = $('#stats-grid');
        grid.empty();

        const firstDay = new Date(y, m - 1, 1).getDay();
        const daysInMonth = new Date(y, m, 0).getDate();
        const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;

        colors.forEach(color => {
            const completedTodosForCat = todosData.filter(t => {
                if (!t.is_completed || t.category !== color) return false;
                const cDate = t.completed_date || t.target_date;
                return cDate && cDate.startsWith(monthPrefix);
            });

            let html = `<div class="stats-card" onclick="openStatsDetail('${color}')">`;
            html += `<div class="stats-card-title"><i class="xi-heart" style="color: var(--cat-${color}); font-size: 16px;"></i></div><div class="mini-cal">`;
            for (let i = 0; i < firstDay; i++) html += `<div class="mini-day" style="background: transparent;"></div>`;

            let completedCount = 0;
            for (let i = 1; i <= daysInMonth; i++) {
                const dStr = `${monthPrefix}-${String(i).padStart(2, '0')}`;
                const dayTodos = completedTodosForCat.filter(t => (t.completed_date || t.target_date) === dStr);
                const completed = dayTodos.length;

                let bgStyle = ``;
                let dayHtml = ``; 
                if (completed > 0) {
                    const ratio = Math.max(0.3, Math.min(1, completed / 3)); 
                    bgStyle = `background: var(--cat-${color}); opacity: ${ratio};`;
                    completedCount += completed;
                    dayHtml = completed; 
                }
                html += `<div class="mini-day" style="${bgStyle}">${dayHtml}</div>`;
            }
            html += `</div><div class="stats-card-total"><i class="xi-check-circle"></i> ${completedCount}</div></div>`; 
            grid.append(html);
        });
    }

    window.changeStatsMonth = function(dir) {
        statsDate.setMonth(statsDate.getMonth() + dir);
        if ($('#stats-detail-overlay').is(':visible') && currentStatsCategory) renderStatsDetail(currentStatsCategory);
        else renderStatsMain();
    };

    window.openStatsDetail = function(color) {
        currentStatsCategory = color;
        statsSelectedDateStr = getFormatDate(new Date()); 
        $('#sd-header-title').html(`<i class="xi-heart" style="color: var(--cat-${color}); font-size: 16px;"></i>`);
        renderStatsDetail(color);
        $('#stats-detail-overlay').css('display', 'flex').hide().fadeIn(150);
    };

    window.closeStatsDetail = function() { 
        $('#stats-detail-overlay').fadeOut(150, function() { currentStatsCategory = null; }); 
    };

    window.selectStatsDate = function(dStr) {
        statsSelectedDateStr = dStr;
        if (currentStatsCategory) renderStatsDetail(currentStatsCategory);
    };

    function renderStatsDetail(color) {
        const y = statsDate.getFullYear();
        const m = statsDate.getMonth() + 1;
        $('#sd-month-display').text(`${y}년 ${m}월`);
        $('#sd-ym-picker').val(`${y}-${String(m).padStart(2,'0')}`);

        const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;
        
        const completedTodos = todosData.filter(t => {
            if (!t.is_completed || t.category !== color) return false;
            const cDate = t.completed_date || t.target_date;
            return cDate && cDate.startsWith(monthPrefix);
        });

        $('#sd-val-days span').text(`${new Set(completedTodos.map(t => t.completed_date || t.target_date)).size}일`);
        $('#sd-val-total span').text(`${completedTodos.length}`);
        
        const grid = $('#sd-cal-grid');
        grid.empty();
        const daysKor = ['일', '월', '화', '수', '목', '금', '토'];
        daysKor.forEach(d => grid.append(`<div class="cal-day-name">${d}</div>`));

        const firstDay = new Date(y, m - 1, 1).getDay();
        const daysInMonth = new Date(y, m, 0).getDate();
        for (let i = 0; i < firstDay; i++) grid.append('<div></div>');

        let weeklyCounts = [0, 0, 0, 0, 0]; 

        for (let i = 1; i <= daysInMonth; i++) {
            const dStr = `${monthPrefix}-${String(i).padStart(2, '0')}`;
            const dayTodos = completedTodos.filter(t => (t.completed_date || t.target_date) === dStr);
            const weekIdx = Math.floor((i - 1 + firstDay) / 7);
            if (weekIdx < 5) weeklyCounts[weekIdx] += dayTodos.length;

            let classes = "cal-day-cell";
            if (dStr === statsSelectedDateStr) classes += " is-selected";

            let extraHtml = "";
            let dayNumHtml = i;

            if (dayTodos.length > 0) {
                dayNumHtml = `<span style="display: flex; align-items: center; justify-content: center; width: 22px; height: 22px; background-color: var(--cat-${color}); border-radius: 50%; margin: 0 auto; color: #fff; font-size: inherit; font-weight: normal;">${i}</span>`;
                extraHtml = `<div style="position:absolute; bottom:-12px; font-size:7.5px; color:var(--cat-${color}); font-weight:bold;">${dayTodos.length}개</div>`;
            }
            grid.append(`<div class="${classes}" onclick="selectStatsDate('${dStr}')">${dayNumHtml}${extraHtml}</div>`);
        }

        const chart = $('#sd-chart');
        chart.empty();
        const maxCount = Math.max(...weeklyCounts, 1); 

        for (let w = 0; w < 5; w++) {
            const count = weeklyCounts[w];
            const heightPct = (count / maxCount) * 100;
            const barBg = count > 0 ? `var(--cat-${color})` : 'rgba(0,0,0,0.05)';
            chart.append(`<div class="sd-bar-wrap"><div class="sd-bar" style="height: ${heightPct}%; background: ${barBg};">${count > 0 ? `<div class="sd-bar-val">${count}</div>` : ''}</div><div class="sd-bar-label">${w+1}주차</div></div>`);
        }

        const sdList = $('#sd-list');
        sdList.empty();
        
        let targetTodos = completedTodos.filter(t => (t.completed_date || t.target_date) === statsSelectedDateStr);
        
        if (targetTodos.length === 0) {
            sdList.append('<div style="width: 100%; text-align:center; color:var(--sub-color); padding: 10px 0; font-size: 8px;">해당 카테고리의 완료 내역이 없습니다.</div>');
        } else {
            targetTodos = getSortedTodos(targetTodos, false);
            const keyword = $('#sd-search').val()?.toLowerCase() || '';
            targetTodos.forEach(todo => {
                const itemHtml = $(createTodoHTML(todo, true)); 
                if (keyword && !todo.content.toLowerCase().includes(keyword)) itemHtml.hide();
                sdList.append(itemHtml);
            });
        }
    }

    window.toggleComplete = async function(id, el, event) {
        if(event) event.stopPropagation();
        const todo = todosData.find(t => t.id == id);
        if(!todo) return;
        
        const newVal = !todo.is_completed;
        const item = $(el).closest('.todo-item');
        const colorHex = `var(--cat-${todo.category})`;

        if (newVal) {
            $(el).css('background-color', colorHex);
            item.addClass('completed').css('transform', 'scale(0.98)');
            todo.completed_date = getFormatDate(new Date()); 
        } else {
            $(el).css('background-color', 'transparent');
            item.removeClass('completed').css('transform', 'scale(1)');
            todo.completed_date = null; 
        }

        setTimeout(async () => {
            const { error } = await supabase.from('todos')
                .update({ is_completed: newVal, completed_date: todo.completed_date })
                .eq('id', id);
            if (error) { alert("🚨 상태 변경 실패: " + error.message); return; }
            todo.is_completed = newVal;
            refreshAllViews();
        }, 300); 
    };

    window.quickAddTodo = async function() {
        const content = $('#qa-input').val().trim();
        if (!content) return;
        
        const targetStr = getFormatDate(new Date());
        const isInstant = $('#qa-instant-complete').is(':checked'); 

        const newTodo = {
            content: content,
            category: $('#qa-color-val').val(),
            matrix_quadrant: parseInt($('#qa-quad').val()),
            is_completed: isInstant,
            target_date: targetStr,
            completed_date: isInstant ? targetStr : null,
            subtasks: [],
            sort_order: Date.now() 
        };
        
        const { data, error } = await supabase.from('todos').insert([newTodo]).select();
        if (error) { alert("🚨 할 일 추가 실패!\n원인: " + error.message); return; }

        if (data) {
            todosData.push(data[0]);
            $('#qa-input').val('');
            $('#qa-instant-complete').prop('checked', false); 
            selectColor('gray', 'qa');
            refreshAllViews();
        }
    };

    window.openDetailedModal = function(id = null, useSelectedDate = false) {
        currentSubtasks = []; 
        
        if (id) {
            const todo = todosData.find(t => t.id == id);
            if (todo) {
                $('#dm-id').val(todo.id);
                $('#dm-input').val(todo.content);
                $('#dm-quad').val(todo.matrix_quadrant);
                
                $('#dm-target-date').val(todo.target_date || '');
                $('#dm-completed-date').val(todo.completed_date || '');

                $('#dm-repeat').val(todo.repeat_type || 'none');
                selectColor(todo.category, 'dm'); 
                
                if (todo.subtasks && Array.isArray(todo.subtasks)) {
                    currentSubtasks = JSON.parse(JSON.stringify(todo.subtasks)); 
                }
                $('#dm-delete-btn').show(); 
            }
        } else {
            $('#dm-id').val('');
            $('#dm-input').val('');
            
            const defaultDateStr = useSelectedDate ? getFormatDate(selectedDate) : getFormatDate(new Date());
            $('#dm-target-date').val(defaultDateStr);
            $('#dm-completed-date').val('');
            
            $('#dm-quad').val($('#qa-quad').val() || 0);
            $('#dm-repeat').val('none');
            selectColor($('#qa-color-val').val() || 'gray', 'dm'); 
            $('#dm-delete-btn').hide();
        }
        
        $('#dm-new-subtask').val('');
        renderSubtasksUI();
        $('#detail-modal-overlay').css('display', 'flex').hide().fadeIn(150);
    };
    
    window.closeDetailedModal = function() { $('#detail-modal-overlay').fadeOut(150); currentSubtasks = []; };

    window.moveOrder = async function(dir) {
        const id = $('#dm-id').val();
        if (!id) return; 
        const todo = todosData.find(t => t.id == id);
        if (!todo) return;

        let siblings = todosData.filter(t => t.target_date === todo.target_date && t.matrix_quadrant === todo.matrix_quadrant);
        siblings = getSortedTodos(siblings, false);
        
        const idx = siblings.findIndex(t => t.id == id);
        if (dir === 'up' && idx > 0) await swapOrder(siblings[idx], siblings[idx - 1]);
        else if (dir === 'down' && idx < siblings.length - 1) await swapOrder(siblings[idx], siblings[idx + 1]);
    };

    async function swapOrder(item1, item2) {
        let o1 = item1.sort_order || item1.id;
        let o2 = item2.sort_order || item2.id;
        item1.sort_order = o2; item2.sort_order = o1;
        refreshAllViews(); 
        await supabase.from('todos').update({ sort_order: item1.sort_order }).eq('id', item1.id);
        await supabase.from('todos').update({ sort_order: item2.sort_order }).eq('id', item2.id);
    }

    window.addSubtaskFromUI = function() {
        const text = $('#dm-new-subtask').val().trim();
        if (!text) return;
        currentSubtasks.push({ content: text, is_completed: false });
        $('#dm-new-subtask').val('');
        renderSubtasksUI();
    };

    window.toggleSubtask = function(index) {
        if (currentSubtasks[index]) {
            currentSubtasks[index].is_completed = !currentSubtasks[index].is_completed;
            renderSubtasksUI();
        }
    };

    window.deleteSubtask = function(index) {
        currentSubtasks.splice(index, 1);
        renderSubtasksUI();
    };

    window.updateSubtaskText = function(index, val) {
        if (currentSubtasks[index]) currentSubtasks[index].content = val.trim();
    };

    function renderSubtasksUI() {
        const list = $('#dm-subtasks-list');
        list.empty();
        const currentColor = $('#dm-color-val').val();
        const colorHex = `var(--cat-${currentColor})`;
        
        currentSubtasks.forEach((st, idx) => {
            const boxBg = st.is_completed ? colorHex : 'transparent';
            const checkBox = `<div class="custom-checkbox" style="border: 1.2px solid ${colorHex}; background-color: ${boxBg}; width: 8px; height: 8px;" onclick="toggleSubtask(${idx})"></div>`;
            const textClass = st.is_completed ? 'completed' : '';
            
            list.append(`
                <div class="modal-subtask-item">
                    ${checkBox}
                    <input type="text" class="modal-subtask-text ${textClass}" value="${st.content}" onchange="updateSubtaskText(${idx}, this.value)">
                    <i class="xi-close" style="color: var(--sub-color); font-size: 10px; cursor: pointer; opacity: 0.5;" onclick="deleteSubtask(${idx})"></i>
                </div>
            `);
        });
    }

    window.saveDetailedTodo = async function() {
        const id = $('#dm-id').val();
        const content = $('#dm-input').val().trim();
        if (!content) return;

        const targetDateVal = $('#dm-target-date').val() || null;
        const compDateVal = $('#dm-completed-date').val() || null;

        let isParentCompleted = false;
        let autoCompDate = null;
        if (currentSubtasks.length > 0 && currentSubtasks.every(st => st.is_completed)) {
            isParentCompleted = true;
            autoCompDate = getFormatDate(new Date());
        }

        const finalIsCompleted = compDateVal ? true : (currentSubtasks.length > 0 ? isParentCompleted : false);
        const finalCompDate = compDateVal ? compDateVal : (isParentCompleted ? autoCompDate : null);

        const todoData = {
            content: content,
            category: $('#dm-color-val').val(),
            matrix_quadrant: parseInt($('#dm-quad').val()),
            target_date: targetDateVal,
            completed_date: finalCompDate,
            is_completed: finalIsCompleted,
            repeat_type: $('#dm-repeat').val(),
            subtasks: currentSubtasks 
        };

        if (id) {
            const { data, error } = await supabase.from('todos').update(todoData).eq('id', id).select();
            if(error) { alert("🚨 수정 저장 실패: " + error.message); return; }
            if(data) {
                const index = todosData.findIndex(t => t.id == id);
                if(index > -1) todosData[index] = data[0];
            }
        } else {
            todoData.sort_order = Date.now();
            const { data, error } = await supabase.from('todos').insert([todoData]).select();
            if(error) { alert("🚨 새로 저장 실패: " + error.message); return; }
            if(data) todosData.push(data[0]);
        }

        closeDetailedModal();
        refreshAllViews();
    };

    window.deleteTodoFromModal = async function() {
        const id = $('#dm-id').val();
        if (!id) return;
        if (!confirm("정말 이 할 일을 삭제하시겠습니까?")) return;
        
        const { error } = await supabase.from('todos').delete().eq('id', id);
        if (error) { alert('🚨 삭제 실패: ' + error.message); return; }

        todosData = todosData.filter(t => t.id != id);
        closeDetailedModal();
        refreshAllViews();
    };

    function refreshAllViews() {
        renderMatrix();
        renderWeekly();
        renderCalendar();
        renderStatsMain();
        if ($('#stats-detail-overlay').is(':visible') && currentStatsCategory) {
            renderStatsDetail(currentStatsCategory);
        }
    }

    $(document).ready(function() {
        $('#qa-input').on('keypress', function(e) {
            if(e.which === 13) { e.preventDefault(); quickAddTodo(); }
        });
        $('#dm-new-subtask').on('keypress', function(e) {
            if(e.which === 13) { e.preventDefault(); addSubtaskFromUI(); }
        });
        $('.detail-modal-card').on('click', function(e) {
            e.stopPropagation();
        });
        
        fetchTodos(); 
        // 실시간: 다른 화면·기기에서 할 일이 바뀌면 바로 (ghdb.live)
        if (window.ghdb && window.ghdb.live) {
            const anchor = document.getElementById('qa-input') || document.querySelector('#content-area > *');
            window.ghdb.live.on('data/todos.json', () => {
                const typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.value;
                if (!typing && !$('.todo-modal-overlay:visible').length) fetchTodos();
            }, anchor);
        }
    });

})();
