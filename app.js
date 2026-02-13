
(function(){
  'use strict';

  /* ======== FIREBASE SETUP ======== */
  const firebaseConfig = {
    databaseURL: "https://smart-study-planner-142f4-default-rtdb.asia-southeast1.firebasedatabase.app"
  };
  firebase.initializeApp(firebaseConfig);
  const db = firebase.database();

  const FB_PATHS = {
    ss_subjects: 'subjects',
    ss_tasks:    'tasks',
    ss_schedule: 'schedule',
    ss_prefs:    'prefs',
    ss_prodlogs: 'prodlogs'
  };

  const LS = {SUB:'ss_subjects', TASK:'ss_tasks', SCHED:'ss_schedule', PREF:'ss_prefs', PROD:'ss_prodlogs'};


  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  function uid(prefix='id'){return prefix+Math.random().toString(36).slice(2,9)}

  // Reading from localStorage 
  function read(key){try{return JSON.parse(localStorage.getItem(key))||[];}catch(e){return []}}

  // Writing to localStorage AND syncing to Firebase
  function write(key, val){
    localStorage.setItem(key, JSON.stringify(val));
    const fbPath = FB_PATHS[key];
    if(fbPath){
      db.ref(fbPath).set(val).catch(err => console.warn('Firebase write failed:', err));
    }
  }


  function syncFromFirebase(){
    const keys = [LS.SUB, LS.TASK, LS.SCHED, LS.PREF];
    const promises = keys.map(key => {
      const fbPath = FB_PATHS[key];
      return db.ref(fbPath).once('value').then(snap => {
        const val = snap.val();
        if(val !== null){
          localStorage.setItem(key, JSON.stringify(val));
        }
      });
    });
    return Promise.all(promises)
      .then(() => { refreshAllViews(); showToast('Synced with cloud', 2000); })
      .catch(err => console.warn('Firebase sync failed (using local data):', err));
  }

  function setupRealtimeListeners(){
    Object.entries(FB_PATHS).forEach(([lsKey, fbPath]) => {
      db.ref(fbPath).on('value', snap => {
        const val = snap.val();
        if(val !== null){
          const current = localStorage.getItem(lsKey);
          const incoming = JSON.stringify(val);
          if(current !== incoming){
            localStorage.setItem(lsKey, incoming);
            refreshAllViews();
          }
        }
      });
    });
  }

  // Re-render all views based on current localStorage
  function refreshAllViews(){
    renderDashboard(); renderSubjects(); renderTasks();
    renderSchedule(); renderAnalytics(); renderProductivity();
    applyTheme(); renderRecentActivity(); renderQuote();
  }


  function ensureDefaults(){
    // Only set localStorage defaults — never push empty data to Firebase
    if(!localStorage.getItem(LS.SUB)) localStorage.setItem(LS.SUB, JSON.stringify([]));
    if(!localStorage.getItem(LS.TASK)) localStorage.setItem(LS.TASK, JSON.stringify([]));
    if(!localStorage.getItem(LS.SCHED)) localStorage.setItem(LS.SCHED, JSON.stringify([]));
    if(!localStorage.getItem(LS.PREF)) localStorage.setItem(LS.PREF, JSON.stringify({theme:'light'}));
    if(!localStorage.getItem(LS.PROD)) localStorage.setItem(LS.PROD, JSON.stringify([]));
  }

  // Modal utilities
  const modal = $('#modal');
  const modalBody = $('#modal-body');
  const modalClose = $('#modal-close');
  function showModal(html){
    modalBody.innerHTML = '';
    modalBody.appendChild(html);
    modal.classList.remove('hidden');
  }
  function hideModal(){
    modal.classList.add('hidden');
    modalBody.innerHTML = '';
  }
  modalClose.addEventListener('click', hideModal);

  // Toast
  const toast = $('#toast');
  function showToast(msg, timeout=3000){ toast.textContent = msg; toast.classList.remove('hidden'); setTimeout(()=>toast.classList.add('hidden'), timeout); }

  // Mobile detection
  function isMobile(){ return window.innerWidth <= 640; }

  // Hamburger menu
  const hamburger = $('#hamburger');
  const mainNav   = $('#main-nav');
  function closeNav(){ mainNav.classList.remove('open'); hamburger.classList.remove('open'); }
  hamburger.addEventListener('click', ()=>{
    mainNav.classList.toggle('open');
    hamburger.classList.toggle('open');
  });

  // NAV
  function setupNav(){
    $$('.nav-btn').forEach(b=>b.addEventListener('click',e=>{
      $$('.nav-btn').forEach(n=>n.classList.remove('active'));
      e.target.classList.add('active');
      showView(e.target.dataset.nav);
      closeNav();
    }));
  }
  function showView(id){
    $$('.view').forEach(v=>v.classList.add('hidden'));
    $('#'+id).classList.remove('hidden');
    if(id==='dashboard') renderDashboard();
    if(id==='subjects') renderSubjects();
    if(id==='schedule') renderSchedule();
    if(id==='tasks') renderTasks();
    if(id==='analytics') renderAnalytics();
    if(id==='productivity') renderProductivity();
  }

  // Time-based greeting
  function updateGreeting(){
    const h = new Date().getHours();
    let greet = 'Good evening';
    if(h < 12) greet = 'Good morning';
    else if(h < 17) greet = 'Good afternoon';
    const el = $('#greeting');
    const sub = $('#greeting-sub');
    if(el) el.textContent = greet + '!';
    if(sub){
      const pending = read(LS.TASK).filter(t=>t.status!=='completed').length;
      const schedToday = read(LS.SCHED).filter(s=>s.day===((new Date().getDay()+6)%7)).length;
      sub.textContent = pending > 0
        ? `You have ${pending} pending task${pending>1?'s':''} and ${schedToday} session${schedToday!==1?'s':''} today.`
        : 'All caught up! Plan your next study session.';
    }
  }


  /* ======== SUBJECTS ======== */
  function renderSubjects(){
    const list = $('#subjects-list'); list.innerHTML='';
    const emptyEl = $('#subjects-empty');
    const subs = read(LS.SUB);

    if(subs.length === 0){
      if(emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    if(emptyEl) emptyEl.classList.add('hidden');

    subs.forEach(s=>{
      const prioClass = (s.priority||'Normal').toLowerCase();
      const el = document.createElement('div'); el.className='subject-item'; el.style.borderLeftColor = s.color||'#ccc';
      el.innerHTML = `<div class="subject-meta">
          <strong>${s.name}</strong>
          <small><span class="priority-pill ${prioClass}">${s.priority||'Normal'}</span></small>
        </div>
        <div class="subject-actions">
          <button class="btn" data-id="${s.id}" data-action="edit">Edit</button>
          <button class="btn danger" data-id="${s.id}" data-action="del">Delete</button>
        </div>`;
      list.appendChild(el);
    });
    list.querySelectorAll('button[data-action]').forEach(b=>b.addEventListener('click',handleSubjectAction));
    populateScheduleSelect();
  }
  function handleSubjectAction(e){
    const id = e.target.dataset.id; const action = e.target.dataset.action;
    if(action==='edit') openSubjectForm(read(LS.SUB).find(x=>x.id===id));
    if(action==='del'){
      if(!confirm('Delete subject? This removes it from tasks and schedule too.')) return;
      const subs = read(LS.SUB).filter(s=>s.id!==id); write(LS.SUB,subs);
      let tasks = read(LS.TASK).map(t=> t.subjectId===id?({...t,subjectId:null}):t); write(LS.TASK,tasks);
      let sched = read(LS.SCHED).filter(e=>e.subjectId!==id); write(LS.SCHED,sched);
      renderSubjects(); showToast('Subject deleted');
    }
  }
  function openSubjectForm(item){
    const isEdit = !!item; const form = document.createElement('form');
    form.innerHTML = `
      <h3>${isEdit?'Edit':'Add'} Subject</h3>
      <label>Name <input name="name" type="text" required value="${item?item.name:''}"></label>
      <label>Priority <select name="priority">
        <option ${item&&item.priority==='Low'?'selected':''}>Low</option>
        <option ${!item||item.priority==='Normal'?'selected':''}>Normal</option>
        <option ${item&&item.priority==='High'?'selected':''}>High</option>
      </select></label>
      <label>Color <input type="color" name="color" value="${item?item.color:'#7c3aed'}"></label>
      <div style="margin-top:14px"><button class="btn primary" style="width:100%">Save Subject</button></div>`;
    form.addEventListener('submit',e=>{
      e.preventDefault(); const fd = new FormData(form); const name = fd.get('name').trim(); const priority = fd.get('priority'); const color = fd.get('color');
      if(!name) return;
      const subs = read(LS.SUB);
      if(isEdit){ const idx = subs.findIndex(s=>s.id===item.id); subs[idx] = {...subs[idx],name,priority,color}; }
      else subs.push({id:uid('sub_'),name,priority,color});
      write(LS.SUB,subs); renderSubjects(); hideModal(); showToast(isEdit?'Subject updated':'Subject added');
    });
    showModal(form);
  }


  /* ======== TASKS ======== */
  let currentFilter = 'all';

  function renderTasks(){
    const list = $('#tasks-list'); list.innerHTML='';
    const emptyEl = $('#tasks-empty');
    let tasks = read(LS.TASK); const subs = read(LS.SUB);
    tasks.sort((a,b)=> new Date(a.deadline||0)-new Date(b.deadline||0));

    // Apply filter
    let filtered = tasks;
    if(currentFilter === 'pending') filtered = tasks.filter(t=>t.status!=='completed');
    if(currentFilter === 'completed') filtered = tasks.filter(t=>t.status==='completed');

    if(filtered.length === 0){
      if(emptyEl){
        emptyEl.classList.remove('hidden');
        emptyEl.querySelector('p').textContent = currentFilter !== 'all'
          ? `No ${currentFilter} tasks.`
          : 'No tasks yet. Add a task to track your assignments and exams!';
      }
      return;
    }
    if(emptyEl) emptyEl.classList.add('hidden');

    filtered.forEach(t=>{
      const subject = subs.find(s=>s.id===t.subjectId);
      const isCompleted = t.status === 'completed';
      const isOverdue = !isCompleted && t.deadline && new Date(t.deadline) < new Date();
      let badgeClass = isCompleted ? 'completed' : (isOverdue ? 'overdue' : 'pending');
      let badgeText  = isCompleted ? 'Done' : (isOverdue ? 'Overdue' : 'Pending');

      const el = document.createElement('div');
      el.className = 'subject-item' + (isCompleted ? ' task-completed' : '');
      el.style.borderLeftColor = subject ? subject.color : (isOverdue ? '#ef4444' : '#ccc');
      el.innerHTML = `<div class="subject-meta">
          <strong>${t.title}</strong>
          <small class="muted">${t.type} — ${t.deadline?new Date(t.deadline).toLocaleDateString():'No deadline'}${subject?(' • '+subject.name):''}</small>
          <span class="task-badge ${badgeClass}">${badgeText}</span>
        </div>
        <div class="subject-actions">
          <button class="btn ${isCompleted?'':'success'}" data-id="${t.id}" data-action="toggle">${isCompleted?'Undo':'Done'}</button>
          <button class="btn danger" data-id="${t.id}" data-action="del">Delete</button>
        </div>`;
      list.appendChild(el);
    });
    list.querySelectorAll('button[data-action]').forEach(b=>b.addEventListener('click',handleTaskAction));
  }

  function setupTaskFilter(){
    $$('.filter-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        $$('.filter-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        currentFilter = e.target.dataset.filter;
        renderTasks();
      });
    });
  }

  function handleTaskAction(e){ const id = e.target.dataset.id; const action = e.target.dataset.action; let tasks = read(LS.TASK);
    if(action==='toggle'){ tasks = tasks.map(t=> t.id===id?{...t,status: t.status==='completed'?'pending':'completed'}:t); write(LS.TASK,tasks); renderTasks(); renderDashboard(); showToast('Task updated'); }
    if(action==='del'){ if(!confirm('Delete task?')) return; tasks = tasks.filter(t=>t.id!==id); write(LS.TASK,tasks); renderTasks(); renderDashboard(); showToast('Task removed'); }
  }
  function openTaskForm(){ const subs = read(LS.SUB);
    const form = document.createElement('form');
    form.innerHTML = `
      <h3>Add Task</h3>
      <label>Title <input name="title" type="text" required></label>
      <label>Type <select name="type"><option>Assignment</option><option>Exam</option><option>Project</option><option>Reading</option></select></label>
      <label>Subject <select name="subject"><option value="">-- none --</option>${subs.map(s=>`<option value="${s.id}">${s.name}</option>`).join('')}</select></label>
      <label>Deadline <input type="date" name="deadline"></label>
      <div style="margin-top:14px"><button class="btn primary" style="width:100%">Add Task</button></div>`;
    form.addEventListener('submit',e=>{ e.preventDefault(); const fd=new FormData(form); const title=fd.get('title').trim(); const type=fd.get('type'); const subjectId=fd.get('subject')||null; const deadline=fd.get('deadline')||null; const tasks=read(LS.TASK); tasks.push({id:uid('task_'),title,type,subjectId,deadline,status:'pending',created:Date.now()}); write(LS.TASK,tasks); hideModal(); renderTasks(); renderDashboard(); showToast('Task added'); });
    showModal(form);
  }

  
  /* ======== SCHEDULE ======== */
  const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  let mobileDay = (new Date().getDay() + 6) % 7;

  function populateScheduleSelect(){
    const sel = $('#schedule-subject-select');
    sel.innerHTML = '';
    sel.appendChild(new Option('-- choose subject --',''));
    read(LS.SUB).forEach(s => sel.appendChild(new Option(s.name, s.id)));

    // Wire up mutual exclusion only once
    if(!sel._schedWired){
      sel._schedWired = true;
      sel.addEventListener('change', () => {
        if(sel.value){ const ci = $('#schedule-custom-input'); if(ci) ci.value = ''; }
      });
      const customInput = $('#schedule-custom-input');
      if(customInput){
        customInput.addEventListener('input', () => {
          if(customInput.value.trim()) sel.value = '';
        });
      }
    }
  }

  function renderDayTabs(){
    const container = $('#day-tabs');
    container.innerHTML = '';
    DAYS.forEach((d, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-tab' + (i === mobileDay ? ' active' : '');
      btn.textContent = d;
      btn.addEventListener('click', () => {
        mobileDay = i;
        renderSchedule();
      });
      container.appendChild(btn);
    });
  }

  function renderSchedule(){
    const grid = $('#schedule-grid');
    grid.innerHTML = '';
    const sched = read(LS.SCHED);
    const mobile = isMobile();

    renderDayTabs();

    function renderSlotContent(slot, entry){
      if(!entry) return;
      if(entry.subjectId){
        const sub = read(LS.SUB).find(x => x.id === entry.subjectId);
        slot.innerHTML = `<div class="s-title">${sub ? sub.name : 'Unknown'}</div><div class="s-sub">${sub ? sub.priority : ''}</div>`;
        slot.style.borderLeftColor = sub ? sub.color : '#ccc';
      } else if(entry.customName){
        slot.innerHTML = `<div class="s-title">${entry.customName}</div><div class="s-sub">Custom</div>`;
        slot.style.borderLeftColor = entry.customColor || '#8b5cf6';
      }
      slot.style.borderLeftWidth = '3px';
      slot.style.background = 'var(--accent-light)';
    }

    if (mobile) {
      const headerHour = document.createElement('div');
      headerHour.className = 'slot'; headerHour.style.fontWeight = '700';
      headerHour.textContent = 'Time';
      grid.appendChild(headerHour);

      const headerDay = document.createElement('div');
      headerDay.className = 'slot'; headerDay.style.fontWeight = '700';
      headerDay.textContent = DAYS[mobileDay];
      grid.appendChild(headerDay);

      for (let hour = 6; hour <= 24; hour++) {
        const hourCell = document.createElement('div');
        hourCell.className = 'slot'; hourCell.textContent = hour + ':00';
        grid.appendChild(hourCell);

        const slot = document.createElement('div');
        slot.className = 'slot'; slot.dataset.day = mobileDay; slot.dataset.hour = hour;
        const entry = sched.find(s => s.day === mobileDay && s.hour === hour);
        renderSlotContent(slot, entry);
        slot.addEventListener('click', () => onSlotClick(slot));
        grid.appendChild(slot);
      }
    } else {
      const headEmpty = document.createElement('div');
      headEmpty.className = 'slot'; headEmpty.style.fontWeight = '700';
      headEmpty.textContent = 'Hour';
      grid.appendChild(headEmpty);

      DAYS.forEach(d => {
        const h = document.createElement('div');
        h.className = 'slot'; h.style.fontWeight = '700'; h.textContent = d;
        grid.appendChild(h);
      });

      for (let hour = 6; hour <= 24; hour++) {
        const hourCell = document.createElement('div');
        hourCell.className = 'slot'; hourCell.textContent = hour + ':00';
        grid.appendChild(hourCell);

        for (let d = 0; d < 7; d++) {
          const slot = document.createElement('div');
          slot.className = 'slot'; slot.dataset.day = d; slot.dataset.hour = hour;
          const entry = sched.find(s => s.day === d && s.hour === hour);
          renderSlotContent(slot, entry);
          slot.addEventListener('click', () => onSlotClick(slot));
          grid.appendChild(slot);
        }
      }
    }
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderSchedule(), 200);
  });

  function onSlotClick(slot){
    const subjSel = $('#schedule-subject-select');
    const customInput = $('#schedule-custom-input');
    const customColor = $('#schedule-custom-color');
    const subjectId = subjSel.value;
    const customName = customInput ? customInput.value.trim() : '';
    const day = Number(slot.dataset.day); const hour = Number(slot.dataset.hour);

    // Nothing selected → clear the slot
    if(!subjectId && !customName){
      let sched = read(LS.SCHED).filter(e=>!(e.day===day && e.hour===hour));
      write(LS.SCHED, sched); renderSchedule(); showToast('Cleared slot'); return;
    }

    const sched = read(LS.SCHED);
    const existing = sched.find(e=>e.day===day && e.hour===hour);
    if(existing){ if(!confirm('Replace existing entry in this slot?')) return; }
    const newSched = sched.filter(e=>!(e.day===day && e.hour===hour));

    if(customName){
      // Custom task entry
      newSched.push({ day, hour, customName, customColor: customColor ? customColor.value : '#8b5cf6' });
    } else {
      // Subject entry
      newSched.push({ day, hour, subjectId });
    }

    write(LS.SCHED, newSched);
    renderSchedule(); showToast('Scheduled'); renderDashboard();
  }


  /* ======== DASHBOARD ======== */
  function renderDashboard(){
    updateGreeting();
    const tasks = read(LS.TASK);
    const subs = read(LS.SUB);
    const sched = read(LS.SCHED);

    // Stats
    $('#total-subjects').textContent = subs.length;
    const pending = tasks.filter(t=>t.status!=='completed');
    const completed = tasks.filter(t=>t.status==='completed');
    $('#pending-tasks').textContent = pending.length;
    $('#completed-tasks').textContent = completed.length;
    $('#study-hours').textContent = sched.length;

    // Upcoming deadlines
    const upcoming = $('#upcoming-deadlines'); upcoming.innerHTML='';
    const deadlineTasks = pending.filter(t=>t.deadline).sort((a,b)=> new Date(a.deadline)-new Date(b.deadline));
    if(deadlineTasks.length === 0){
      upcoming.innerHTML = '<li style="color:var(--muted);font-style:italic">No upcoming deadlines</li>';
    } else {
      deadlineTasks.slice(0,5).forEach(t=>{
        const li=document.createElement('li');
        const daysLeft = Math.ceil((new Date(t.deadline) - new Date()) / (1000*60*60*24));
        const urgency = daysLeft <= 1 ? 'color:var(--danger);font-weight:600' : (daysLeft <= 3 ? 'color:var(--warning)' : '');
        li.innerHTML = `<span style="${urgency}">${t.title}</span> — ${new Date(t.deadline).toLocaleDateString()} <small class="muted">(${daysLeft <= 0 ? 'overdue!' : daysLeft+'d left'})</small>`;
        upcoming.appendChild(li);
      });
    }

    // Today's schedule
    const today = $('#today-schedule'); today.innerHTML='';
    const now = new Date(); const dayIndex = (now.getDay()+6)%7;
    const todaySched = sched.filter(s=>s.day===dayIndex).sort((a,b)=>a.hour-b.hour);
    if(todaySched.length === 0){
      today.innerHTML = '<li style="color:var(--muted);font-style:italic">No sessions today</li>';
    } else {
      todaySched.slice(0,6).forEach(s=>{
        const sub = s.subjectId ? subs.find(x=>x.id===s.subjectId) : null;
        const name = sub ? sub.name : (s.customName || 'Unknown');
        const li = document.createElement('li');
        const currentHour = now.getHours();
        const isNow = s.hour === currentHour;
        li.innerHTML = `<span style="${isNow?'font-weight:700;color:var(--accent)':''}">${s.hour}:00</span> — ${name} ${isNow?'<small style="color:var(--accent)">(now)</small>':''}`;
        today.appendChild(li);
      });
    }

    // Refresh sidebar widgets
    renderRecentActivity();
    renderQuote();
  }


  /* ======== ANALYTICS ======== */
  function renderAnalytics(){
    const area = $('#analytics-area'); area.innerHTML='';
    const summary = $('#analytics-summary'); summary.innerHTML='';
    const subs = read(LS.SUB); const tasks = read(LS.TASK); const sched = read(LS.SCHED);

    // Summary cards
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t=>t.status==='completed').length;
    const completionRate = totalTasks ? Math.round((completedTasks/totalTasks)*100) : 0;
    const totalHours = sched.length;
    const overdue = tasks.filter(t=>t.status!=='completed' && t.deadline && new Date(t.deadline)<new Date()).length;
    const pendingCount = tasks.filter(t=>t.status!=='completed').length;

    // Calculate streak (days with scheduled sessions leading up to today)
    const todayDay = (new Date().getDay()+6)%7;
    let streak = 0;
    for(let d = todayDay; d >= 0; d--){
      if(sched.some(s=>s.day===d)) streak++;
      else break;
    }

    const summaryData = [
      {val: subs.length, label: 'Subjects'},
      {val: totalHours, label: 'Study Hrs/Wk'},
      {val: completionRate + '%', label: 'Completion'},
      {val: overdue, label: 'Overdue'},
      {val: pendingCount, label: 'Pending'},
      {val: streak + 'd', label: 'Streak'}
    ];
    summaryData.forEach(d => {
      const card = document.createElement('div');
      card.className = 'summary-card';
      card.innerHTML = `<div class="summary-val">${d.val}</div><div class="summary-label">${d.label}</div>`;
      summary.appendChild(card);
    });

    if(subs.length===0){
      area.innerHTML = '<div class="empty-state"><p>No subjects yet. Add subjects to see detailed analytics.</p></div>';
      return;
    }

    // === Subject Progress (2-column grid) ===
    const progressHeading = document.createElement('h3');
    progressHeading.style.cssText = 'font-size:1.05rem;margin-bottom:12px;color:var(--text-secondary)';
    progressHeading.textContent = 'Subject Progress';
    area.appendChild(progressHeading);

    const progressGrid = document.createElement('div');
    progressGrid.className = 'analytics-grid';

    subs.forEach(s=>{
      const subTasks = tasks.filter(t=>t.subjectId===s.id);
      const done = subTasks.filter(t=>t.status==='completed').length;
      const total = subTasks.length;
      const pct = total ? Math.round((done/total)*100) : 0;
      const schedHours = sched.filter(e=>e.subjectId===s.id).length;

      const block = document.createElement('div');
      block.className = 'analytics-item';
      block.innerHTML = `
        <div class="analytics-item-head">
          <strong><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${s.color};margin-right:8px"></span>${s.name}</strong>
          <span class="analytics-pct">${pct}%</span>
        </div>
        <div class="progress" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
        <div style="display:flex;gap:16px;margin-top:8px;font-size:0.8125rem;color:var(--muted)">
          <span>${done}/${total} tasks</span>
          <span>${schedHours} hrs/wk</span>
        </div>`;
      progressGrid.appendChild(block);
    });
    area.appendChild(progressGrid);

    // === Two-panel row: Study Time Distribution + Task Type Breakdown ===
    const panels = document.createElement('div');
    panels.className = 'analytics-panels';

    // LEFT: Study Time Distribution (horizontal bars)
    const hoursBySub = {};
    sched.forEach(e=>hoursBySub[e.subjectId] = (hoursBySub[e.subjectId]||0)+1);
    const maxHours = Math.max(...Object.values(hoursBySub), 1);

    let distHTML = '<h3>Study Time Distribution</h3><div class="h-bar-chart">';
    subs.forEach(s=>{
      const hrs = hoursBySub[s.id] || 0;
      const pct = Math.round((hrs/maxHours)*100);
      distHTML += `<div class="h-bar-row">
        <span class="h-bar-label">${s.name}</span>
        <div class="h-bar-track"><div class="h-bar-fill" style="width:${pct}%;background:${s.color}"></div></div>
        <span class="h-bar-val">${hrs}h</span>
      </div>`;
    });
    distHTML += '</div>';
    const distPanel = document.createElement('div');
    distPanel.className = 'analytics-panel';
    distPanel.innerHTML = distHTML;
    panels.appendChild(distPanel);

    // RIGHT: Task Type Breakdown
    const typeColors = {Assignment:'#3b82f6', Exam:'#ef4444', Project:'#8b5cf6', Reading:'#22c55e'};
    const typeCounts = {};
    tasks.forEach(t=>typeCounts[t.type] = (typeCounts[t.type]||0)+1);

    let typeHTML = '<h3>Task Type Breakdown</h3><div class="type-breakdown">';
    Object.entries(typeCounts).sort((a,b)=>b[1]-a[1]).forEach(([type, count])=>{
      const color = typeColors[type] || '#94a3b8';
      const pct = totalTasks ? Math.round((count/totalTasks)*100) : 0;
      typeHTML += `<div class="type-row">
        <div class="type-row-left"><span class="type-dot" style="background:${color}"></span>${type}</div>
        <div class="type-row-right">${count} (${pct}%)</div>
      </div>`;
    });
    if(Object.keys(typeCounts).length===0) typeHTML += '<p style="color:var(--muted);font-size:0.8125rem">No tasks yet</p>';
    typeHTML += '</div>';
    const typePanel = document.createElement('div');
    typePanel.className = 'analytics-panel';
    typePanel.innerHTML = typeHTML;
    panels.appendChild(typePanel);

    area.appendChild(panels);

    // === Second row: Weekly Schedule Load + Insights ===
    const panels2 = document.createElement('div');
    panels2.className = 'analytics-panels';

    // LEFT: Weekly Schedule Load (vertical bars)
    const DAYS_SHORT = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
    const dayHours = [0,0,0,0,0,0,0];
    sched.forEach(e=>dayHours[e.day]++);
    const maxDayH = Math.max(...dayHours, 1);

    let weekHTML = '<h3>Weekly Schedule Load</h3><div class="week-chart">';
    DAYS_SHORT.forEach((d,i)=>{
      const h = dayHours[i];
      const hPct = Math.round((h/maxDayH)*100);
      weekHTML += `<div class="week-bar-col">
        <div class="week-bar" style="height:${hPct}%"></div>
        <span class="week-bar-label">${d}</span>
      </div>`;
    });
    weekHTML += '</div>';
    const weekPanel = document.createElement('div');
    weekPanel.className = 'analytics-panel';
    weekPanel.innerHTML = weekHTML;
    panels2.appendChild(weekPanel);

    // RIGHT: Insights
    const topId = Object.keys(hoursBySub).sort((a,b)=>hoursBySub[b]-hoursBySub[a])[0];
    const topName = subs.find(s=>s.id===topId)?.name || '—';
    const leastId = Object.keys(hoursBySub).sort((a,b)=>hoursBySub[a]-hoursBySub[b])[0];
    const leastName = subs.find(s=>s.id===leastId)?.name || '—';
    const avgPerSubject = subs.length ? (totalHours/subs.length).toFixed(1) : 0;
    const busyDay = DAYS_SHORT[dayHours.indexOf(Math.max(...dayHours))];
    const freeDay = DAYS_SHORT[dayHours.indexOf(Math.min(...dayHours))];

    const insightPanel = document.createElement('div');
    insightPanel.className = 'analytics-panel';
    insightPanel.innerHTML = `
      <h3>Insights</h3>
      <div style="display:flex;flex-direction:column;gap:10px;font-size:0.875rem">
        <p><strong>Most scheduled:</strong> ${topName}</p>
        <p><strong>Least scheduled:</strong> ${leastName}</p>
        <p><strong>Avg hrs/subject:</strong> ${avgPerSubject}</p>
        <p><strong>Busiest day:</strong> ${busyDay}</p>
        <p><strong>Lightest day:</strong> ${freeDay}</p>
        <p><strong>Completion rate:</strong> ${completionRate}%</p>
        <p><strong>Overdue tasks:</strong> ${overdue}</p>
        <p><strong>Study streak:</strong> ${streak} day${streak!==1?'s':''}</p>
      </div>`;
    panels2.appendChild(insightPanel);

    area.appendChild(panels2);
  }


  /* ======== PRODUCTIVITY TRACKER ======== */

  // SVG icons for productivity hints/patterns (14px inline icons)
  const PROD_ICONS = {
    warn:    '<svg class="hint-icon hint-warn" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    check:   '<svg class="hint-icon hint-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    up:      '<svg class="hint-icon hint-info" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>',
    fire:    '<svg class="hint-icon hint-fire" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    thumb:   '<svg class="hint-icon hint-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/><path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>',
    clip:    '<svg class="hint-icon hint-info" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>',
    meh:     '<svg class="hint-icon hint-warn" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="8" y1="15" x2="16" y2="15"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
    link:    '<svg class="hint-icon hint-info" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    down:    '<svg class="hint-icon hint-warn" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></svg>',
    phone:   '<svg class="hint-icon hint-warn" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>',
    bolt:    '<svg class="hint-icon hint-fire" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    cal:     '<svg class="hint-icon hint-info" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    trophy:  '<svg class="hint-icon hint-fire" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>',
    chart:   '<svg class="hint-icon hint-info" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  };

  function todayKey(){
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }

  function calcProductivityScore(log){
    const deepWork = parseFloat(log.deepWork) || 0;
    const planned = parseInt(log.tasksPlanned) || (log.dailyTasks ? log.dailyTasks.length : 0);
    const completed = parseInt(log.tasksCompleted) || (log.dailyTasks ? log.dailyTasks.filter(t=>t.done).length : 0);
    const distractionMin = parseFloat(log.distractionTime) || 0;
    const completionPct = planned > 0 ? (completed / planned) * 100 : 0;
    const distractionHrs = distractionMin / 60;
    return parseFloat(((deepWork * 2) + (completionPct / 10) - (distractionHrs * 2)).toFixed(1));
  }

  function getCompletionPct(log){
    const planned = parseInt(log.tasksPlanned) || (log.dailyTasks ? log.dailyTasks.length : 0);
    const completed = parseInt(log.tasksCompleted) || (log.dailyTasks ? log.dailyTasks.filter(t=>t.done).length : 0);
    return planned > 0 ? Math.round((completed / planned) * 100) : 0;
  }

  function getTaskCounts(log){
    if(log.dailyTasks && log.dailyTasks.length > 0){
      return { planned: log.dailyTasks.length, completed: log.dailyTasks.filter(t=>t.done).length };
    }
    return { planned: parseInt(log.tasksPlanned)||0, completed: parseInt(log.tasksCompleted)||0 };
  }

  function getAvgEnergy(log){
    const m = parseFloat(log.energyMorning) || 0;
    const a = parseFloat(log.energyAfternoon) || 0;
    const e = parseFloat(log.energyEvening) || 0;
    let cnt = 0;
    let sum = 0;
    if(log.energyMorning){ cnt++; sum += m; }
    if(log.energyAfternoon){ cnt++; sum += a; }
    if(log.energyEvening){ cnt++; sum += e; }
    return cnt > 0 ? (sum / cnt).toFixed(1) : 0;
  }

  function openDailyLogForm(existingLog){
    const isEdit = !!existingLog;
    const log = existingLog || {};

    // Build the list of tasks to show in the checklist
    // Start with existing tasks from the Tasks manager (pending ones)
    const allTasks = read(LS.TASK);
    const pendingTasks = allTasks.filter(t => t.status !== 'completed');
    const completedTasks = allTasks.filter(t => t.status === 'completed');

    // If editing, use saved dailyTasks; otherwise build from current tasks
    let dailyTasks = [];
    if(isEdit && log.dailyTasks){
      dailyTasks = log.dailyTasks.map(t => ({...t}));
    } else {
      // Auto-populate: all pending tasks as unchecked, recently completed as checked
      pendingTasks.forEach(t => {
        dailyTasks.push({ title: t.title, done: false, taskId: t.id });
      });
      // Include tasks completed today
      const todayStr = log.date || todayKey();
      completedTasks.forEach(t => {
        // avoid duplicates
        if(!dailyTasks.find(dt => dt.taskId === t.id)){
          dailyTasks.push({ title: t.title, done: true, taskId: t.id });
        }
      });
    }

    const form = document.createElement('form');
    form.className = 'prod-log-form';
    form.innerHTML = `
      <h3>${isEdit ? 'Edit' : 'Log'} Daily Productivity</h3>
      <label>Date <input name="date" type="date" required value="${log.date || todayKey()}"></label>
      <label>Deep Work Hours <input name="deepWork" type="number" step="0.5" min="0" max="24" required value="${log.deepWork || ''}" placeholder="e.g. 4.5"></label>

      <div class="prod-tasks-section">
        <div class="prod-tasks-header">
          <span class="prod-tasks-title">Today&rsquo;s Tasks</span>
          <span class="prod-tasks-count" id="log-task-count">0 / 0</span>
        </div>
        <div class="prod-task-list" id="log-task-list"></div>
        <div class="prod-task-add-row">
          <input type="text" id="log-task-input" placeholder="Add a quick task..." class="prod-task-input" />
          <button type="button" id="log-task-add-btn" class="btn btn-sm primary">+ Add</button>
        </div>
      </div>

      <label>Distraction Time (minutes) <input name="distractionTime" type="number" min="0" required value="${log.distractionTime || ''}" placeholder="e.g. 45"></label>
      <label>Sleep Hours <input name="sleepHours" type="number" step="0.5" min="0" max="24" required value="${log.sleepHours || ''}" placeholder="e.g. 7"></label>
      <fieldset style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;margin-bottom:14px">
        <legend style="font-size:0.875rem;font-weight:600;color:var(--text-secondary);padding:0 6px">Energy Level (1–10)</legend>
        <label>Morning <input name="energyMorning" type="number" min="1" max="10" value="${log.energyMorning || ''}" placeholder="1-10"></label>
        <label>Afternoon <input name="energyAfternoon" type="number" min="1" max="10" value="${log.energyAfternoon || ''}" placeholder="1-10"></label>
        <label>Evening <input name="energyEvening" type="number" min="1" max="10" value="${log.energyEvening || ''}" placeholder="1-10"></label>
      </fieldset>
      <label>What went well? <textarea name="wentWell" rows="2" placeholder="e.g. Finished 3 DSA problems">${log.wentWell || ''}</textarea></label>
      <label>What wasted time? <textarea name="wastedTime" rows="2" placeholder="e.g. 30 min scrolling Instagram">${log.wastedTime || ''}</textarea></label>
      <div style="margin-top:14px"><button class="btn primary" style="width:100%">${isEdit ? 'Update' : 'Save'} Log</button></div>`;

    // Render task checklist inside the form
    const taskListEl = form.querySelector('#log-task-list');
    const taskCountEl = form.querySelector('#log-task-count');

    function updateTaskCount(){
      const done = dailyTasks.filter(t => t.done).length;
      taskCountEl.textContent = `${done} / ${dailyTasks.length} done`;
      taskCountEl.className = 'prod-tasks-count' + (dailyTasks.length > 0 && done === dailyTasks.length ? ' all-done' : '');
    }

    function renderTaskChecklist(){
      taskListEl.innerHTML = '';
      if(dailyTasks.length === 0){
        taskListEl.innerHTML = '<div class="prod-task-empty">No tasks added. Add tasks below or they auto-load from your Task Manager.</div>';
        updateTaskCount();
        return;
      }
      dailyTasks.forEach((task, idx) => {
        const row = document.createElement('div');
        row.className = 'prod-task-row' + (task.done ? ' task-checked' : '');
        row.innerHTML = `
          <label class="prod-task-check-label">
            <input type="checkbox" class="prod-task-checkbox" data-idx="${idx}" ${task.done ? 'checked' : ''} />
            <span class="prod-task-checkmark"></span>
            <span class="prod-task-text">${task.title}</span>
          </label>
          <button type="button" class="prod-task-remove" data-idx="${idx}" title="Remove">&times;</button>`;
        taskListEl.appendChild(row);
      });

      // Checkbox toggle
      taskListEl.querySelectorAll('.prod-task-checkbox').forEach(cb => {
        cb.addEventListener('change', e => {
          const i = parseInt(e.target.dataset.idx);
          dailyTasks[i].done = e.target.checked;
          renderTaskChecklist();
        });
      });

      // Remove button
      taskListEl.querySelectorAll('.prod-task-remove').forEach(btn => {
        btn.addEventListener('click', e => {
          const i = parseInt(e.target.dataset.idx);
          dailyTasks.splice(i, 1);
          renderTaskChecklist();
        });
      });

      updateTaskCount();
    }

    renderTaskChecklist();

    // Add task button
    const addInput = form.querySelector('#log-task-input');
    const addBtn = form.querySelector('#log-task-add-btn');
    function addQuickTask(){
      const val = addInput.value.trim();
      if(!val) return;
      dailyTasks.push({ title: val, done: false, taskId: null });
      addInput.value = '';
      renderTaskChecklist();
      addInput.focus();
    }
    addBtn.addEventListener('click', addQuickTask);
    addInput.addEventListener('keydown', e => {
      if(e.key === 'Enter'){ e.preventDefault(); addQuickTask(); }
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const fd = new FormData(form);
      const entry = {
        id: isEdit ? log.id : uid('prod_'),
        date: fd.get('date'),
        deepWork: parseFloat(fd.get('deepWork')),
        dailyTasks: dailyTasks.map(t => ({ title: t.title, done: t.done, taskId: t.taskId || null })),
        tasksPlanned: dailyTasks.length,
        tasksCompleted: dailyTasks.filter(t => t.done).length,
        distractionTime: parseFloat(fd.get('distractionTime')),
        sleepHours: parseFloat(fd.get('sleepHours')),
        energyMorning: fd.get('energyMorning') ? parseInt(fd.get('energyMorning')) : null,
        energyAfternoon: fd.get('energyAfternoon') ? parseInt(fd.get('energyAfternoon')) : null,
        energyEvening: fd.get('energyEvening') ? parseInt(fd.get('energyEvening')) : null,
        wentWell: fd.get('wentWell').trim(),
        wastedTime: fd.get('wastedTime').trim(),
        created: isEdit ? log.created : Date.now()
      };

      // Also sync task status back to the main Task Manager
      let mainTasks = read(LS.TASK);
      dailyTasks.forEach(dt => {
        if(dt.taskId){
          const mainTask = mainTasks.find(t => t.id === dt.taskId);
          if(mainTask){
            mainTask.status = dt.done ? 'completed' : 'pending';
          }
        }
      });
      write(LS.TASK, mainTasks);

      let logs = read(LS.PROD);
      if(isEdit){
        const idx = logs.findIndex(l => l.id === log.id);
        if(idx !== -1) logs[idx] = entry;
      } else {
        const dup = logs.findIndex(l => l.date === entry.date);
        if(dup !== -1){
          if(!confirm('A log for this date already exists. Replace it?')) return;
          logs[dup] = entry;
        } else {
          logs.push(entry);
        }
      }
      write(LS.PROD, logs);
      hideModal();
      renderProductivity();
      renderTasks();
      renderDashboard();
      showToast(isEdit ? 'Log updated' : 'Daily log saved');
    });
    showModal(form);
  }

  function renderProductivity(){
    const logs = read(LS.PROD);
    logs.sort((a,b) => b.date.localeCompare(a.date));

    // --- Today's metrics ---
    const todayLog = logs.find(l => l.date === todayKey());

    if(todayLog){
      const score = calcProductivityScore(todayLog);
      const compPct = getCompletionPct(todayLog);
      const avgE = getAvgEnergy(todayLog);

      const scoreEl = $('#prod-score-value');
      if(scoreEl) scoreEl.textContent = score;
      const circleEl = $('#prod-score-circle');
      if(circleEl){
        circleEl.className = 'prod-score-circle ' + (score >= 8 ? 'score-great' : score >= 4 ? 'score-good' : 'score-low');
      }

      const pmDw = $('#pm-deepwork'); if(pmDw) pmDw.textContent = todayLog.deepWork + 'h';
      const pmComp = $('#pm-completion'); if(pmComp) pmComp.textContent = compPct + '%';
      const pmDist = $('#pm-distraction'); if(pmDist) pmDist.textContent = todayLog.distractionTime + 'm';
      const pmEn = $('#pm-energy'); if(pmEn) pmEn.textContent = avgE;
      const pmSl = $('#pm-sleep'); if(pmSl) pmSl.textContent = todayLog.sleepHours + 'h';
    } else {
      $('#prod-score-value').textContent = '--';
      $('#prod-score-circle').className = 'prod-score-circle';
      ['pm-deepwork','pm-completion','pm-distraction','pm-energy','pm-sleep'].forEach(id => {
        const el = $('#'+id); if(el) el.textContent = '--';
      });
    }

    // --- Logs Table ---
    const tbody = $('#prod-logs-body');
    const emptyEl = $('#prod-logs-empty');
    tbody.innerHTML = '';

    if(logs.length === 0){
      if(emptyEl) emptyEl.classList.remove('hidden');
    } else {
      if(emptyEl) emptyEl.classList.add('hidden');
      logs.forEach(log => {
        const score = calcProductivityScore(log);
        const compPct = getCompletionPct(log);
        const avgE = getAvgEnergy(log);
        const tc = getTaskCounts(log);
        const scoreClass = score >= 8 ? 'score-great' : score >= 4 ? 'score-good' : 'score-low';
        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${log.date}</td>
          <td>${log.deepWork}h</td>
          <td>${tc.planned}</td>
          <td>${tc.completed}</td>
          <td>${compPct}%</td>
          <td>${log.distractionTime}m</td>
          <td>${log.sleepHours}h</td>
          <td>${avgE}</td>
          <td><span class="prod-score-pill ${scoreClass}">${score}</span></td>
          <td>
            <button class="btn btn-sm" data-id="${log.id}" data-action="edit-log">Edit</button>
            <button class="btn danger btn-sm" data-id="${log.id}" data-action="del-log">Del</button>
          </td>`;
        tbody.appendChild(tr);
      });
      tbody.querySelectorAll('button[data-action]').forEach(btn => {
        btn.addEventListener('click', e => {
          const id = e.target.dataset.id;
          const action = e.target.dataset.action;
          if(action === 'edit-log'){
            const log = read(LS.PROD).find(l => l.id === id);
            if(log) openDailyLogForm(log);
          }
          if(action === 'del-log'){
            if(!confirm('Delete this log?')) return;
            const prodLogs = read(LS.PROD).filter(l => l.id !== id);
            write(LS.PROD, prodLogs);
            renderProductivity();
            showToast('Log deleted');
          }
        });
      });
    }

    // --- Weekly Analysis ---
    renderWeeklyAnalysis(logs);

    // --- Score Trend Chart ---
    renderScoreTrend(logs);
  }

  function renderWeeklyAnalysis(allLogs){
    // Get logs from last 7 days
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 6);
    const weekKey = weekAgo.getFullYear() + '-' + String(weekAgo.getMonth()+1).padStart(2,'0') + '-' + String(weekAgo.getDate()).padStart(2,'0');
    const weekLogs = allLogs.filter(l => l.date >= weekKey);

    const n = weekLogs.length;

    // Avg deep work
    const avgDw = n > 0 ? (weekLogs.reduce((s,l) => s + (parseFloat(l.deepWork)||0), 0) / n).toFixed(1) : '--';
    const dwEl = $('#pw-avg-deepwork'); if(dwEl) dwEl.textContent = avgDw !== '--' ? avgDw + 'h' : '--';
    const dwHint = $('#pw-deepwork-hint');
    if(dwHint){
      if(avgDw === '--') dwHint.textContent = 'No data this week';
      else if(parseFloat(avgDw) < 3) dwHint.innerHTML = PROD_ICONS.warn + ' Below 3h — focus system needs improvement';
      else if(parseFloat(avgDw) >= 4) dwHint.innerHTML = PROD_ICONS.check + ' Great! 4h+ average — solid direction';
      else dwHint.innerHTML = PROD_ICONS.up + ' Getting there — aim for 4h+';
    }

    // Avg productivity score
    const avgScore = n > 0 ? (weekLogs.reduce((s,l) => s + calcProductivityScore(l), 0) / n).toFixed(1) : '--';
    const scoreEl = $('#pw-avg-score'); if(scoreEl) scoreEl.textContent = avgScore;
    const scoreHint = $('#pw-score-hint');
    if(scoreHint){
      if(avgScore === '--') scoreHint.textContent = 'No data this week';
      else if(parseFloat(avgScore) >= 8) scoreHint.innerHTML = PROD_ICONS.fire + ' Excellent weekly performance';
      else if(parseFloat(avgScore) >= 4) scoreHint.innerHTML = PROD_ICONS.thumb + ' Decent — push for consistency';
      else scoreHint.innerHTML = PROD_ICONS.warn + ' Low — identify and remove time leaks';
    }

    // Avg completion %
    const avgComp = n > 0 ? Math.round(weekLogs.reduce((s,l) => s + getCompletionPct(l), 0) / n) : '--';
    const compEl = $('#pw-avg-completion'); if(compEl) compEl.textContent = avgComp !== '--' ? avgComp + '%' : '--';
    const compHint = $('#pw-completion-hint');
    if(compHint){
      if(avgComp === '--') compHint.textContent = 'No data this week';
      else if(avgComp >= 80) compHint.innerHTML = PROD_ICONS.check + ' High completion rate — well planned';
      else if(avgComp >= 50) compHint.innerHTML = PROD_ICONS.clip + ' Plan fewer tasks or improve focus';
      else compHint.innerHTML = PROD_ICONS.warn + ' Over-planning? Reduce task count';
    }

    // Avg sleep
    const avgSleep = n > 0 ? (weekLogs.reduce((s,l) => s + (parseFloat(l.sleepHours)||0), 0) / n).toFixed(1) : '--';
    const sleepEl = $('#pw-avg-sleep'); if(sleepEl) sleepEl.textContent = avgSleep !== '--' ? avgSleep + 'h' : '--';
    const sleepHint = $('#pw-sleep-hint');
    if(sleepHint){
      if(avgSleep === '--') sleepHint.textContent = 'No data this week';
      else if(parseFloat(avgSleep) >= 7) sleepHint.innerHTML = PROD_ICONS.check + ' Good sleep — supports focus';
      else if(parseFloat(avgSleep) >= 6) sleepHint.innerHTML = PROD_ICONS.meh + ' Borderline — try to get 7h+';
      else sleepHint.innerHTML = PROD_ICONS.warn + ' Sleep deficit hurts productivity';
    }

    // --- Pattern Detection ---
    const patternList = $('#prod-patterns-list');
    if(!patternList) return;
    patternList.innerHTML = '';

    if(n < 2){
      patternList.innerHTML = '<li class="muted">Need at least 2 daily logs to detect patterns.</li>';
      return;
    }

    const patterns = [];

    // Sleep vs productivity correlation
    const lowSleepLogs = weekLogs.filter(l => (parseFloat(l.sleepHours)||0) < 6);
    const goodSleepLogs = weekLogs.filter(l => (parseFloat(l.sleepHours)||0) >= 7);
    if(lowSleepLogs.length > 0 && goodSleepLogs.length > 0){
      const avgScoreLow = lowSleepLogs.reduce((s,l) => s + calcProductivityScore(l), 0) / lowSleepLogs.length;
      const avgScoreGood = goodSleepLogs.reduce((s,l) => s + calcProductivityScore(l), 0) / goodSleepLogs.length;
      if(avgScoreGood > avgScoreLow + 1){
        patterns.push(PROD_ICONS.link + ' Low sleep days have lower productivity scores. Sleep matters!');
      }
    }

    // Biggest time leak (most common "wastedTime" words)
    const wasteWords = {};
    weekLogs.forEach(l => {
      if(l.wastedTime){
        l.wastedTime.toLowerCase().split(/[\s,;.]+/).forEach(w => {
          if(w.length > 3) wasteWords[w] = (wasteWords[w]||0) + 1;
        });
      }
    });
    const topWaste = Object.entries(wasteWords).sort((a,b)=>b[1]-a[1])[0];
    if(topWaste && topWaste[1] >= 2){
      patterns.push(PROD_ICONS.down + ` Biggest time leak keyword: "${topWaste[0]}" (mentioned ${topWaste[1]} times)`);
    }

    // High distraction days
    const highDistract = weekLogs.filter(l => (parseFloat(l.distractionTime)||0) > 60);
    if(highDistract.length > 0){
      patterns.push(PROD_ICONS.phone + ` ${highDistract.length} day${highDistract.length>1?'s':''} with 60+ min distractions this week`);
    }

    // Energy pattern
    const energyLogs = weekLogs.filter(l => l.energyMorning && l.energyAfternoon && l.energyEvening);
    if(energyLogs.length >= 2){
      const avgMorn = energyLogs.reduce((s,l)=>s+l.energyMorning,0)/energyLogs.length;
      const avgAft = energyLogs.reduce((s,l)=>s+l.energyAfternoon,0)/energyLogs.length;
      const avgEve = energyLogs.reduce((s,l)=>s+l.energyEvening,0)/energyLogs.length;
      const best = avgMorn >= avgAft && avgMorn >= avgEve ? 'Morning' : avgAft >= avgEve ? 'Afternoon' : 'Evening';
      patterns.push(PROD_ICONS.bolt + ` Peak energy period: ${best} — schedule deep work here`);
    }

    // Weekend vs weekday comparison
    const weekdays = weekLogs.filter(l => { const d = new Date(l.date).getDay(); return d >= 1 && d <= 5; });
    const weekends = weekLogs.filter(l => { const d = new Date(l.date).getDay(); return d === 0 || d === 6; });
    if(weekdays.length > 0 && weekends.length > 0){
      const wdScore = weekdays.reduce((s,l)=>s+calcProductivityScore(l),0)/weekdays.length;
      const weScore = weekends.reduce((s,l)=>s+calcProductivityScore(l),0)/weekends.length;
      if(wdScore > weScore + 1.5) patterns.push(PROD_ICONS.cal + ' Weekends are significantly less productive than weekdays');
      else if(weScore > wdScore + 1.5) patterns.push(PROD_ICONS.cal + ' Weekends are more productive — consider your weekday schedule');
    }

    // Best and worst days
    if(weekLogs.length >= 3){
      const sorted = [...weekLogs].sort((a,b) => calcProductivityScore(b) - calcProductivityScore(a));
      patterns.push(PROD_ICONS.trophy + ` Best day: ${sorted[0].date} (Score: ${calcProductivityScore(sorted[0])})`);
      patterns.push(PROD_ICONS.down + ` Worst day: ${sorted[sorted.length-1].date} (Score: ${calcProductivityScore(sorted[sorted.length-1])})`);
    }

    if(patterns.length === 0){
      patterns.push(PROD_ICONS.chart + ' Keep logging! More data = better insights.');
    }

    patterns.forEach(p => {
      const li = document.createElement('li');
      li.innerHTML = p;
      patternList.appendChild(li);
    });
  }

  function renderScoreTrend(allLogs){
    const wrap = $('#prod-chart-wrap');
    if(!wrap) return;
    wrap.innerHTML = '';

    // Last 14 days
    const days = [];
    for(let i = 13; i >= 0; i--){
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'));
    }

    const scores = days.map(dateKey => {
      const log = allLogs.find(l => l.date === dateKey);
      return log ? calcProductivityScore(log) : null;
    });

    const maxScore = Math.max(...scores.filter(s => s !== null), 10);
    const minScore = Math.min(...scores.filter(s => s !== null), 0);
    const range = Math.max(maxScore - Math.min(minScore, 0), 1);

    let chartHTML = '<div class="prod-bar-chart">';
    days.forEach((dateKey, i) => {
      const score = scores[i];
      const label = dateKey.slice(5); // MM-DD
      const dayName = new Date(dateKey).toLocaleDateString('en', {weekday:'short'});
      if(score !== null){
        const hPct = Math.max(((score - Math.min(minScore,0)) / range) * 100, 4);
        const scoreClass = score >= 8 ? 'bar-great' : score >= 4 ? 'bar-good' : 'bar-low';
        chartHTML += `<div class="prod-bar-col">
          <div class="prod-bar-tip">${score}</div>
          <div class="prod-bar ${scoreClass}" style="height:${hPct}%"></div>
          <span class="prod-bar-label">${dayName}<br>${label}</span>
        </div>`;
      } else {
        chartHTML += `<div class="prod-bar-col">
          <div class="prod-bar-tip">-</div>
          <div class="prod-bar bar-empty" style="height:4%"></div>
          <span class="prod-bar-label">${dayName}<br>${label}</span>
        </div>`;
      }
    });
    chartHTML += '</div>';
    wrap.innerHTML = chartHTML;
  }


  /* ======== SETTINGS ======== */
  function applyTheme(){
    const prefs = read(LS.PREF);
    if(prefs.theme==='dark') document.body.classList.add('dark');
    else document.body.classList.remove('dark');
    const icon = $('#nav-theme-toggle .theme-icon');
    if(icon) icon.textContent = prefs.theme==='dark' ? '\u2600' : '\u263E';
  }
  function toggleTheme(){
    const prefs = read(LS.PREF);
    prefs.theme = prefs.theme==='dark' ? 'light' : 'dark';
    write(LS.PREF, prefs);
    applyTheme();
    showToast(prefs.theme==='dark' ? 'Dark mode on' : 'Light mode on');
  }
  function exportData(){
    const data = {subjects:read(LS.SUB), tasks:read(LS.TASK), schedule:read(LS.SCHED), prefs:read(LS.PREF), prodlogs:read(LS.PROD)};
    const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download='smart-study-planner-export.json';
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    showToast('Data exported');
  }
  function resetAll(){
    if(!confirm('Reset all local data? Cloud data will be preserved.')) return;
    // Only clear localStorage — never touch Firebase
    localStorage.removeItem(LS.SUB); localStorage.removeItem(LS.TASK);
    localStorage.removeItem(LS.SCHED); localStorage.removeItem(LS.PREF);
    localStorage.removeItem(LS.PROD);
    ensureDefaults();
    // Restore data from Firebase into the now-empty localStorage
    syncFromFirebase().then(() => {
      refreshAllViews();
      showToast('Local data reset — restored from cloud');
    }).catch(() => {
      refreshAllViews();
      showToast('Local data reset (offline — cloud sync pending)');
    });
  }

  /* ======== DEADLINE ALERTS ======== */
  function checkDeadlines(){
    const tasks = read(LS.TASK); const now = new Date();
    let changed = false;
    tasks.forEach(t=>{
      if(!t.deadline || t._alerted || t.status==='completed') return;
      const d = new Date(t.deadline); const diff = d - now;
      if(diff>0 && diff < (24*60*60*1000)){
        showToast(`Due soon: ${t.title} — ${d.toLocaleDateString()}`,6000);
        t._alerted = true;
        changed = true;
      }
    });
    // Only write back if a task was actually flagged, to avoid pushing empty data
    if(changed) write(LS.TASK,tasks);
  }


  /* ======== FOCUS TIMER (Pomodoro) ======== */
  let timerInterval = null;
  let timerSeconds = 25 * 60;
  let timerRunning = false;
  let timerPreset = 25;

  function updateTimerDisplay(){
    const el = $('#timer-display');
    if(!el) return;
    const m = Math.floor(timerSeconds / 60);
    const s = timerSeconds % 60;
    el.textContent = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
  }

  function startTimer(){
    if(timerRunning) return;
    timerRunning = true;
    timerInterval = setInterval(()=>{
      if(timerSeconds <= 0){
        clearInterval(timerInterval);
        timerRunning = false;
        showToast('Timer done! Take a break.', 5000);
        return;
      }
      timerSeconds--;
      updateTimerDisplay();
    }, 1000);
  }

  function pauseTimer(){
    clearInterval(timerInterval);
    timerRunning = false;
  }

  function resetTimer(){
    pauseTimer();
    timerSeconds = timerPreset * 60;
    updateTimerDisplay();
  }

  function setupTimer(){
    const startBtn = $('#timer-start');
    const pauseBtn = $('#timer-pause');
    const resetBtn = $('#timer-reset');
    if(startBtn) startBtn.addEventListener('click', startTimer);
    if(pauseBtn) pauseBtn.addEventListener('click', pauseTimer);
    if(resetBtn) resetBtn.addEventListener('click', resetTimer);

    $$('.preset-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        $$('.preset-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        timerPreset = Number(e.target.dataset.mins);
        timerSeconds = timerPreset * 60;
        pauseTimer();
        updateTimerDisplay();
      });
    });
    updateTimerDisplay();
  }


  /* ======== RECENT ACTIVITY ======== */
  function renderRecentActivity(){
    const list = $('#recent-activity');
    if(!list) return;
    list.innerHTML = '';

    const tasks = read(LS.TASK);
    const subs = read(LS.SUB);

    // Build activity items from tasks (sorted by created timestamp)
    const activities = [];

    const SVG_CHECK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
    const SVG_PLUS = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';
    const SVG_BOOK = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>';

    tasks.forEach(t => {
      activities.push({
        icon: t.status === 'completed' ? SVG_CHECK : SVG_PLUS,
        iconClass: t.status === 'completed' ? 'done' : 'add',
        text: t.status === 'completed'
          ? `Completed <strong>${t.title}</strong>`
          : `Added task <strong>${t.title}</strong>`,
        time: t.created || Date.now()
      });
    });

    subs.forEach(s => {
      activities.push({
        icon: SVG_BOOK,
        iconClass: 'subject',
        text: `Subject <strong>${s.name}</strong>`,
        time: s.created || Date.now()
      });
    });

    // Sort newest first, take top 6
    activities.sort((a,b) => b.time - a.time);
    const recent = activities.slice(0, 6);

    if(recent.length === 0){
      list.innerHTML = '<li style="color:var(--muted);font-style:italic;padding:8px 0">No activity yet</li>';
      return;
    }

    recent.forEach(a => {
      const li = document.createElement('li');
      const ago = timeAgo(a.time);
      li.innerHTML = `<span class="activity-icon">${a.icon}</span>
        <div><div class="activity-text">${a.text}</div><div class="activity-time">${ago}</div></div>`;
      list.appendChild(li);
    });
  }

  function timeAgo(ts){
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if(mins < 1) return 'just now';
    if(mins < 60) return mins + 'm ago';
    const hours = Math.floor(mins / 60);
    if(hours < 24) return hours + 'h ago';
    const days = Math.floor(hours / 24);
    return days + 'd ago';
  }


  /* ======== MOTIVATIONAL QUOTES ======== */
  const QUOTES = [
    { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
    { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
    { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
    { text: "Don't watch the clock; do what it does. Keep going.", author: "Sam Levenson" },
    { text: "The expert in anything was once a beginner.", author: "Helen Hayes" },
    { text: "Learning is not attained by chance, it must be sought for with ardor.", author: "Abigail Adams" },
    { text: "Education is the passport to the future.", author: "Malcolm X" },
    { text: "The beautiful thing about learning is that no one can take it away from you.", author: "B.B. King" },
    { text: "Study hard what interests you the most in the most undisciplined, irreverent way possible.", author: "Richard Feynman" },
    { text: "Live as if you were to die tomorrow. Learn as if you were to live forever.", author: "Mahatma Gandhi" },
    { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
    { text: "Believe you can and you're halfway there.", author: "Theodore Roosevelt" }
  ];

  function renderQuote(){
    const quoteEl = $('#daily-quote');
    const authorEl = $('#quote-author');
    if(!quoteEl || !authorEl) return;
    // Pick quote based on day of year for consistency within a day
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(),0,0)) / (1000*60*60*24));
    const q = QUOTES[dayOfYear % QUOTES.length];
    quoteEl.innerHTML = `&ldquo;${q.text}&rdquo;`;
    authorEl.innerHTML = `&mdash; ${q.author}`;
  }


  /* ======== QUICK ACTIONS ======== */
  function setupQuickActions(){
    const qaSubject = $('#qa-add-subject');
    const qaTask = $('#qa-add-task');
    const qaSchedule = $('#qa-go-schedule');
    const qaAnalytics = $('#qa-go-analytics');

    if(qaSubject) qaSubject.addEventListener('click', () => openSubjectForm());
    if(qaTask) qaTask.addEventListener('click', () => openTaskForm());
    if(qaSchedule) qaSchedule.addEventListener('click', () => {
      $$('.nav-btn').forEach(n=>n.classList.remove('active'));
      const schedBtn = $$('.nav-btn').find(b=>b.dataset.nav==='schedule');
      if(schedBtn) schedBtn.classList.add('active');
      showView('schedule');
    });
    if(qaAnalytics) qaAnalytics.addEventListener('click', () => {
      $$('.nav-btn').forEach(n=>n.classList.remove('active'));
      const anaBtn = $$('.nav-btn').find(b=>b.dataset.nav==='analytics');
      if(anaBtn) anaBtn.classList.add('active');
      showView('analytics');
    });
  }


  /* ======== INIT ======== */
  function init(){
    ensureDefaults(); setupNav(); setupTaskFilter();

    // Sidebar features & event listeners (UI setup — doesn't depend on data)
    setupTimer(); setupQuickActions(); renderQuote();

    $('#add-subject-btn').addEventListener('click',()=>openSubjectForm());
    $('#add-task-btn').addEventListener('click',openTaskForm);
    $('#add-daily-log-btn').addEventListener('click',()=>openDailyLogForm());
    $('#clear-schedule').addEventListener('click',()=>{
      if(!confirm('Clear entire week schedule?')) return;
      write(LS.SCHED,[]); renderSchedule(); renderDashboard(); showToast('Week cleared');
    });
    $('#theme-toggle').addEventListener('click',toggleTheme);
    $('#nav-theme-toggle').addEventListener('click',toggleTheme);
    $('#export-data').addEventListener('click',exportData);
    $('#reset-data').addEventListener('click',resetAll);
    modal.addEventListener('click',e=>{ if(e.target===modal) hideModal(); });

    // Firebase-first: pull cloud data into localStorage before rendering,
    // so a cleared localStorage never overwrites Firebase with empty data.
    syncFromFirebase().then(() => {
      refreshAllViews();
      checkDeadlines();
      setupRealtimeListeners();
    }).catch(() => {
      // Offline or Firebase error — render from whatever localStorage has
      refreshAllViews();
      checkDeadlines();
    });
    setInterval(checkDeadlines, 60*60*1000);

    // Auto-refresh all views at midnight so dates stay current
    function scheduleMidnightRefresh(){
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()+1, 0, 0, 5);
      const ms = midnight - now;
      setTimeout(() => {
        refreshAllViews();
        scheduleMidnightRefresh();
      }, ms);
    }
    scheduleMidnightRefresh();

    // Also refresh when user returns to the tab (e.g. after sleeping)
    document.addEventListener('visibilitychange', () => {
      if(!document.hidden) refreshAllViews();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
