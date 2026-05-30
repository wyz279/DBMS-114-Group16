const BASE_USER_URL = 'http://127.0.0.1:3000/api/user';
const BASE_URL      = 'http://localhost:3000';

const currentUser   = JSON.parse(localStorage.getItem('currentUser')) || {};
const currentUserId = currentUser.id || currentUser.user_id || 1;

// ── Chat state
let activeChatroomId  = null; 
let activeRoomData    = null; 
let loadedRooms       = [];  
let pendingChatInfo   = null;  
let pendingItemContext = null; 
let pendingImageFile  = null;

// ————— DOMContentLoaded —————
document.addEventListener('DOMContentLoaded', async () => {
    try { await loadUserProfile();       } catch (e) { console.error('Profile load failed:', e); }
    try { await loadMyListings();        } catch (e) { console.error('Listings load failed:', e); }
    try { await loadHistoryAndRatings(); } catch (e) { console.error('History load failed:', e); }
    try { await loadChatrooms();         } catch (e) { console.error('Chatrooms load failed:', e); }

    document.getElementById('chatPhotoIcon').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('chatPhoto').click();
    });
    document.getElementById('chatPhoto').addEventListener('change', (e) => {
        e.stopPropagation();
        const file = e.target.files[0];
        if (!file) return;
        e.target.value = '';    

        pendingImageFile = file;

        const reader = new FileReader();
        reader.onload = (ev) => { document.getElementById('chatImgPreviewThumb').src = ev.target.result; };
        reader.readAsDataURL(file);

        document.getElementById('chatImgPreviewName').textContent = file.name;
        document.getElementById('chatInput').style.display    = 'none';
        document.getElementById('chatImgPreview').style.display = 'flex';
    });

    document.getElementById('chatImgCancelBtn').addEventListener('click', clearImagePreview);

    document.getElementById('chatSendBtn').addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        try { await sendChatMessage(); } catch (err) { console.error('Chat send error:', err); }
    });
    
    document.getElementById('chatInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const lb = document.getElementById('imgLightbox');
            if (lb) lb.style.display = 'none';
        }
    });

    if (window.location.hash) {
        const tabName = window.location.hash.substring(1);
        if (document.getElementById(tabName)) switchTab(null, tabName);
    }

    // ── 從商品頁跳轉時自動開啟聊天室 ──
    const ctx = sessionStorage.getItem('chatItemContext');
    if (ctx && window.location.hash === '#chat') {
        try {
            const context = JSON.parse(ctx);
            sessionStorage.removeItem('chatItemContext');
            await openOrCreateChatFromItem(context);
        } catch (e) { console.error('Open chat from item failed:', e); }
    }
});

// ————— Tab switching —————
window.switchTab = function(evt, tabName) {
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
    document.getElementById(tabName).classList.add('active');
    if (evt) evt.currentTarget.classList.add('active');
    else document.querySelector(`.tab-btn[onclick*="${tabName}"]`).classList.add('active');
};

// —————  Profile — 載入個人資料 —————
async function loadUserProfile() {
    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_USER_URL}/${currentUserId}`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const u = await res.json();

    document.getElementById('sideAvatar').src          = u.avatar_url || 'https://via.placeholder.com/140';
    document.getElementById('sideNickname').innerText  = u.nickname || u.username || 'User';
    document.getElementById('sideBio').innerText       = u.bio || 'This user has no bio yet.';
    document.getElementById('sideRating').innerText    = `⭐ ${u.credit_score || '0.0'}`;
    document.getElementById('setNickname').value       = u.username || '';
    document.getElementById('setBio').value            = u.bio || '';
    document.getElementById('editAvatarPreview').src   = u.avatar_url || 'https://via.placeholder.com/80';
}

// ————— Listings — 我的刊登 —————
async function loadMyListings() {
    const activeGrid   = document.getElementById('myListingsGrid');
    const rentingGrid  = document.getElementById('myRentingGrid');
    const reservedGrid = document.getElementById('myReservedGrid');
    const isoGrid      = document.getElementById('myISOGrid');
    activeGrid.innerHTML = rentingGrid.innerHTML = reservedGrid.innerHTML = isoGrid.innerHTML = '<p>Loading...</p>';

    try {
        const token = localStorage.getItem('jwtToken');
        const res   = await fetch(`${BASE_USER_URL}/${currentUserId}/items`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        const items = (await res.json()).data || [];
        activeGrid.innerHTML = rentingGrid.innerHTML = reservedGrid.innerHTML = isoGrid.innerHTML = '';

        const buckets = { active: [], renting: [], reserved: [], iso: [] };

        items.forEach(item => {
            if (item.item_type === 'wanted' || item.item_type === 'wanted_rent') {
                buckets.iso.push(item);
                return;
            }
            const s = (item.status || '').toLowerCase();
            if (s === 'completed') return;
            if (s === 'renting')        buckets.renting.push(item);
            else if (s === 'reserved')  buckets.reserved.push(item);
            else                        buckets.active.push(item);
        });

        const EMPTY = '<p style="grid-column:1/-1;color:#888;">No items in this section.</p>';

        // Sale / Rent cards
        [[buckets.active, activeGrid], [buckets.renting, rentingGrid], [buckets.reserved, reservedGrid]]
            .forEach(([list, grid]) => {
                if (list.length === 0) { grid.innerHTML = EMPTY; return; }
                list.forEach(item => {
                    const badge  = item.item_type === 'sale' ? 'sale' : 'rent';
                    const imgSrc = item.first_image
                        ? `${BASE_URL}/uploads/${item.first_image}`
                        : 'https://via.placeholder.com/300x300?text=No+Image';
                    grid.innerHTML += `
                        <div style="border:1px solid #eee;padding:15px;border-radius:15px;background:#fff;
                                    position:relative;display:flex;flex-direction:column;">
                            <span class="type-badge ${badge}">${item.item_type}</span>
                            <div style="height:150px;background:#f5f5f7;border-radius:10px;margin-bottom:12px;overflow:hidden;">
                                <img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;"
                                     onerror="this.src='https://via.placeholder.com/300x300?text=No+Image'">
                            </div>
                            <strong style="display:block;margin-bottom:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                                ${item.title}
                            </strong>
                            <span style="color:var(--primary-purple);font-weight:900;margin-bottom:10px;">
                                $${item.display_price || 0}
                            </span>
                            <a href="edit-item.html?id=${item.item_id}&type=${item.item_type}"
                               style="display:block;margin-top:auto;text-align:center;padding:8px 0;
                                      background:var(--primary-purple);color:white;border-radius:8px;
                                      text-decoration:none;font-weight:700;font-size:13px;">
                                Edit
                            </a>
                        </div>`;
                });
            });

        // ISO cards 
        if (buckets.iso.length === 0) {
            isoGrid.innerHTML = EMPTY;
        } else {
            buckets.iso.forEach(item => {
                const isRentReq = item.item_type === 'wanted_rent';
                const typeLabel = isRentReq ? 'RENT REQUEST' : 'BUY REQUEST';
                const headerCls = isRentReq ? 'iso-card-header wanted-rent' : 'iso-card-header';
                const icon      = isRentReq ? 'fa-rotate' : 'fa-magnifying-glass';

                let priceHtml = '';
                if (isRentReq) {
                    priceHtml = `
                        <div class="iso-price-row">
                            <span class="iso-price-label">Daily Rent</span>
                            <span class="iso-price-value">$${item.p_min || 0} – $${item.p_max || 0}</span>
                        </div>
                        <div class="iso-price-row">
                            <span class="iso-price-label">Deposit</span>
                            <span class="iso-price-value">$${item.p3_min || 0} – $${item.p3_max || 0}</span>
                        </div>`;
                } else {
                    priceHtml = `
                        <div class="iso-price-row">
                            <span class="iso-price-label">Budget</span>
                            <span class="iso-price-value">$${item.p_min || 0} – $${item.p_max || 0}</span>
                        </div>`;
                }

                isoGrid.innerHTML += `
                    <div class="iso-card">
                        <div class="${headerCls}">
                            <div class="iso-card-icon"><i class="fas ${icon}"></i></div>
                            <span class="iso-card-type">${typeLabel}</span>
                        </div>
                        <div class="iso-card-body">
                            <div class="iso-card-title">${item.title}</div>
                            ${priceHtml}
                        </div>
                        <div class="iso-card-footer">
                            <a href="edit-item.html?id=${item.item_id}&type=${item.item_type}" class="iso-card-edit">
                                Edit
                            </a>
                        </div>
                    </div>`;
            });
        }

    } catch (e) {
        console.error(e);
        activeGrid.innerHTML = '<p style="color:red;grid-column:1/-1">Failed to load listings.</p>';
    }
}

// ═══════════════════════════════════════════════════════════
//  History — 交易紀錄
// ═══════════════════════════════════════════════════════════

async function loadHistoryAndRatings() {
    const list = document.getElementById('historyList');
    list.innerHTML = '<p>Loading history...</p>';
    try {
        const token   = localStorage.getItem('jwtToken');
        const res     = await fetch(`${BASE_USER_URL}/${currentUserId}/ratings`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        const ratings = await res.json();
        list.innerHTML = '';

        if (!ratings || ratings.length === 0) {
            list.innerHTML = '<p style="color:#888;">No transaction history yet.</p>';
            return;
        }
        ratings.forEach(r => {
            const stars = '⭐'.repeat(r.score) + '☆'.repeat(5 - r.score);
            list.insertAdjacentHTML('beforeend', `
                <div style="background:#fff;border:1px solid #eee;border-radius:12px;
                            padding:20px;margin-bottom:15px;box-shadow:0 2px 8px rgba(0,0,0,0.03);">
                    <div style="display:flex;justify-content:space-between;align-items:center;
                                border-bottom:1px solid #f5f5f5;padding-bottom:10px;margin-bottom:10px;">
                        <div style="display:flex;align-items:center;gap:10px;">
                            <div style="width:35px;height:35px;background:#8367C7;color:white;border-radius:50%;
                                        display:flex;align-items:center;justify-content:center;font-weight:bold;">
                                ${r.rater_name ? r.rater_name.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div>
                                <div style="font-weight:900;color:#333;font-size:14px;">${r.rater_name || 'Anonymous User'}</div>
                                <div style="font-size:12px;color:#888;">Transaction #${r.transaction_id}</div>
                            </div>
                        </div>
                        <div style="color:#FF9800;font-size:16px;letter-spacing:2px;">${stars}</div>
                    </div>
                    <div style="color:#555;font-size:14px;line-height:1.5;padding:5px 0;">
                        "${r.comment || 'No comment provided.'}"
                    </div>
                </div>`);
        });
    } catch (e) {
        list.innerHTML = '<p style="color:red;">Failed to load history.</p>';
    }
}

// ═══════════════════════════════════════════════════════════
//  Settings — 儲存設定
// ═══════════════════════════════════════════════════════════

window.saveSettings = async function() {
    const username   = document.getElementById('setNickname').value;
    const bio        = document.getElementById('setBio').value;
    const avatar_url = document.getElementById('editAvatarPreview').src;
    try {
        const res = await fetch(`${BASE_USER_URL}/${currentUserId}`, {
            method:  'PUT',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ username, bio, avatar_url })
        });
        if (res.ok) { alert('Profile Updated Successfully!'); location.reload(); }
        else          alert('Failed to update profile.');
    } catch (e) { console.error('saveSettings error:', e); }
};

// ═══════════════════════════════════════════════════════════
//  Chat — 內部 helpers
// ═══════════════════════════════════════════════════════════

/** 直接重拉目前聊天室訊息，不再觸發 click 事件 */
async function reloadCurrentChat() {
    if (!activeChatroomId || !activeRoomData) return;
    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/${activeChatroomId}/messages`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const data = await res.json();
    renderMessages(Array.isArray(data) ? data : (data.data || []), activeRoomData);
}

/** 若尚無 DB 聊天室則先建立，成功後回傳 true */
async function ensureActiveChatroom(token) {
    if (activeChatroomId) return true;
    if (!pendingChatInfo)  return false;

    const res  = await fetch(`${BASE_URL}/chatroom/find-or-create`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
        body:    JSON.stringify({
            seller_id:  pendingChatInfo.seller_id,
            buyer_id:   currentUserId,
            item_id:    pendingChatInfo.item_id,
            item_type:  pendingChatInfo.item_type,
            item_title: pendingChatInfo.item_title,
            item_price: pendingChatInfo.item_price || ''
        })
    });
    const data = await res.json();
    if (!data.success) { console.error('find-or-create failed:', data); return false; }

    activeChatroomId = data.chatroom_id;
    activeRoomData   = { chatroom_id: data.chatroom_id, seller_id: pendingChatInfo.seller_id, buyer_id: currentUserId };
    pendingChatInfo  = null;

    await loadChatrooms();
    document.querySelectorAll('.chat-user').forEach(el =>
        el.classList.toggle('active', el.dataset.chatroomId == activeChatroomId));
    return true;
}

/** 若有待寫入 DB 的 item context，先送出再清除 */
async function flushPendingItemContext(token) {
    if (!pendingItemContext || pendingItemContext.chatroomId != activeChatroomId) return;
    const { item_id, item_type, item_title, item_price } = pendingItemContext;
    await fetch(`${BASE_URL}/message/send`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
        body:    JSON.stringify({
            chatroom_id:     activeChatroomId,
            sender_id:       currentUserId,
            message_content: JSON.stringify({ item_id, item_type, item_title, item_price }),
            message_type:    'item_context'
        })
    });
    pendingItemContext = null;
}

/** 在左側列表頂部插入暫時條目（尚無 DB 聊天室時使用） */
function addVirtualChatroomEntry(context) {
    removeVirtualChatroomEntry();
    clearImagePreview();
    const chatList = document.getElementById('chatList');
    document.querySelectorAll('.chat-user').forEach(el => el.classList.remove('active'));

    const div = document.createElement('div');
    div.className       = 'chat-user active';
    div.dataset.virtual = 'true';
    div.innerHTML = `
        <div style="width:40px;height:40px;border-radius:50%;background:#8367C7;color:white;
            display:flex;align-items:center;justify-content:center;font-weight:bold;
            margin-right:10px;flex-shrink:0;">
            ${(context.seller_name || 'U').charAt(0).toUpperCase()}
        </div>
        <div style="overflow:hidden;">
            <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${context.seller_name || 'User'}
            </div>
        </div>`;
    div.addEventListener('click', () => {
        document.querySelectorAll('.chat-user').forEach(el => el.classList.remove('active'));
        div.classList.add('active');
    });
    chatList.insertBefore(div, chatList.firstChild);
}

function removeVirtualChatroomEntry() {
    document.querySelector('.chat-user[data-virtual="true"]')?.remove();
}

/** 清除圖片預覽，恢復文字輸入框 */
function clearImagePreview() {
    pendingImageFile = null;
    document.getElementById('chatImgPreview').style.display = 'none';
    document.getElementById('chatInput').style.display      = '';
    document.getElementById('chatImgPreviewThumb').removeAttribute('src');
    document.getElementById('chatImgPreviewName').textContent = '';
    document.getElementById('chatInput').focus();
}

/** 上傳並送出暫存的圖片 */
async function sendPendingImage() {
    if (!pendingImageFile || (!activeChatroomId && !pendingChatInfo)) return;

    const file = pendingImageFile;
    clearImagePreview();                         // 先清掉預覽，讓 UI 立刻回到正常狀態

    const token = localStorage.getItem('jwtToken');
    try {
        if (!await ensureActiveChatroom(token)) return;
        await flushPendingItemContext(token);

        const formData = new FormData();
        formData.append('image', file);

        const up = await (await fetch(`${BASE_URL}/message/upload-image`, {
            method:  'POST',
            headers: { 'Authorization': `jwt ${token}` },
            body:    formData
        })).json();
        
        if (!up.success) { alert('Image upload failed'); return; }

        await fetch(`${BASE_URL}/message/send`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body:    JSON.stringify({
                chatroom_id:     activeChatroomId,
                sender_id:       currentUserId,
                message_content: up.url,
                message_type:    'image'
            })
        });
        await reloadCurrentChat();
    } catch (err) { console.error('sendPendingImage error:', err); }
}

/** 開啟圖片放大燈箱 */
function openImageLightbox(src) {
    document.getElementById('imgLightboxImg').src = src;
    document.getElementById('imgLightbox').style.display = 'flex';
}

// ═══════════════════════════════════════════════════════════
//  Chat — 載入聊天室列表
// ═══════════════════════════════════════════════════════════

async function loadChatrooms() {
    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/list/${currentUserId}`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const data  = await res.json();
    loadedRooms = Array.isArray(data) ? data : (data.data || []);

    const chatList = document.getElementById('chatList');
    chatList.innerHTML = '';
    if (loadedRooms.length === 0) {
        chatList.innerHTML = '<p style="padding:15px;color:#888;font-size:13px;">No conversations yet.</p>';
        return;
    }
    loadedRooms.forEach(room => {
        const nick = room.seller_id == currentUserId
            ? (room.buyer_nickname  || `User #${room.buyer_id}`)
            : (room.seller_nickname || `User #${room.seller_id}`);

        const div = document.createElement('div');
        div.className          = 'chat-user';
        div.dataset.chatroomId = room.chatroom_id;
        div.innerHTML = `
            <div style="width:40px;height:40px;border-radius:50%;background:#8367C7;color:white;
                display:flex;align-items:center;justify-content:center;font-weight:bold;
                margin-right:10px;flex-shrink:0;">
                ${nick.charAt(0).toUpperCase()}
            </div>
            <div style="overflow:hidden;">
                <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${nick}
                </div>
            </div>`;
        div.addEventListener('click', () => openChatroom(room));
        chatList.appendChild(div);
    });
}

// ═══════════════════════════════════════════════════════════
//  Chat — 開啟聊天室
// ═══════════════════════════════════════════════════════════

async function openChatroom(room) {
    removeVirtualChatroomEntry();
    activeChatroomId = room.chatroom_id;
    activeRoomData   = room;
    pendingChatInfo  = null;
    if (pendingItemContext && pendingItemContext.chatroomId != room.chatroom_id) pendingItemContext = null;

    document.querySelectorAll('.chat-user').forEach(el =>
        el.classList.toggle('active', el.dataset.chatroomId == room.chatroom_id));

    const nick = room.seller_id == currentUserId
        ? (room.buyer_nickname  || `User #${room.buyer_id}`)
        : (room.seller_nickname || `User #${room.seller_id}`);
    document.getElementById('hubChatHeader').innerHTML = `<div><strong>${nick}</strong></div>`;

    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/${room.chatroom_id}/messages`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const data = await res.json();
    renderMessages(Array.isArray(data) ? data : (data.data || []), room);
}

// ═══════════════════════════════════════════════════════════
//  Chat — 渲染訊息
// ═══════════════════════════════════════════════════════════

function renderMessages(msgs, room) {
    const body       = document.getElementById('hubChatBody');
    const noticeArea = document.getElementById('hubReserveNotice');
    body.innerHTML = '';
    if (noticeArea) noticeArea.innerHTML = '';

    let latestReserve = null;

    msgs.forEach(msg => {
        const isMe = msg.sender_id == currentUserId;

        // item_context — 系統卡片
        if (msg.message_type === 'item_context') {
            const d = JSON.parse(msg.message_content || '{}');
            body.appendChild(buildItemContextCard(d));
            return;
        }

        // reserve_request — 收集最新一筆，稍後掛到通知區
        if (msg.message_type === 'reserve_request') { latestReserve = msg; return; }

        // 一般訊息（text / image）
        const wrapper = document.createElement('div');
        wrapper.className = `msg-wrapper ${isMe ? 'me' : 'other'}`;
        const bubble = document.createElement('div');
        bubble.className = 'msg-bubble';

        if (msg.message_type === 'image') {
            const img = document.createElement('img');
            img.src = msg.message_content;
            img.alt = 'image';
            img.addEventListener('click', () => openImageLightbox(img.src));
            bubble.appendChild(img);
        } else {
            bubble.textContent = msg.message_content;
        }
        wrapper.appendChild(bubble);
        body.appendChild(wrapper);
    });

    // Pending item context（尚未存 DB，屬於此聊天室）
    if (pendingItemContext && pendingItemContext.chatroomId == room.chatroom_id) {
        body.appendChild(buildItemContextCard(pendingItemContext));
    }

    if (latestReserve && noticeArea) noticeArea.appendChild(buildReserveCard(latestReserve, room));

    body.scrollTop = body.scrollHeight;
}

/** 產生 item context 卡片 DOM（供 renderMessages 使用） */
function buildItemContextCard(d) {
    const div = document.createElement('div');
    div.style.cssText = 'text-align:center;padding:6px 0;margin:6px 0;';
    div.innerHTML = `
        <a href="item_detail.html?id=${d.item_id}&type=${d.item_type}"
           style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;
                  background:#f0edfa;border-radius:20px;padding:7px 16px;">
            <span style="font-size:14px;">📦</span>
            <span style="font-weight:700;color:var(--primary-purple);font-size:13px;">${d.item_title}</span>
            ${d.item_price
                ? `<span style="color:#aaa;font-size:12px;">·</span>
                   <span style="color:var(--primary-purple);font-size:13px;font-weight:700;">${d.item_price}</span>`
                : ''}
        </a>`;
    return div;
}

// ═══════════════════════════════════════════════════════════
//  Chat — 從商品頁跳轉時開啟聊天室
// ═══════════════════════════════════════════════════════════

async function openOrCreateChatFromItem(context) {
    const existing = loadedRooms.find(r =>
        (r.seller_id == context.seller_id && r.buyer_id  == currentUserId) ||
        (r.buyer_id  == context.seller_id && r.seller_id == currentUserId)
    );

    if (existing) {
        // 已有聊天室 → 直接開，item context 先暫存記憶體
        activeChatroomId  = existing.chatroom_id;
        activeRoomData    = existing;
        pendingItemContext = { ...context, chatroomId: existing.chatroom_id };

        document.getElementById('hubChatHeader').innerHTML = buildChatHeaderHtml(context);

        const token  = localStorage.getItem('jwtToken');
        const res    = await fetch(`${BASE_URL}/chatroom/${existing.chatroom_id}/messages`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        const data = await res.json();
        renderMessages(Array.isArray(data) ? data : (data.data || []), existing);

        document.querySelectorAll('.chat-user').forEach(el =>
            el.classList.toggle('active', el.dataset.chatroomId == existing.chatroom_id));

    } else {
        // 尚無聊天室 → 只設定本地狀態，不寫 DB
        activeChatroomId = null;
        activeRoomData   = null;
        pendingChatInfo  = { ...context, buyer_id: currentUserId };

        document.getElementById('hubChatHeader').innerHTML = buildChatHeaderHtml(context);

        const body = document.getElementById('hubChatBody');
        const noticeArea = document.getElementById('hubReserveNotice');
        body.innerHTML = '';
        if (noticeArea) noticeArea.innerHTML = '';
        body.appendChild(buildItemContextCard(context));

        addVirtualChatroomEntry(context);
        // 若使用者直接離開頁面，pendingChatInfo 不會寫入 DB ✓
    }
}

function buildChatHeaderHtml(context) {
    return `
        <div>
            <strong>${context.seller_name || 'User'}</strong>
            <a href="item_detail.html?id=${context.item_id}&type=${context.item_type}"
               style="display:block;font-size:11px;color:var(--primary-purple);text-decoration:none;margin-top:2px;">
                📦 ${context.item_title}${context.item_price ? '  ·  ' + context.item_price : ''}
            </a>
        </div>`;
}

// ═══════════════════════════════════════════════════════════
//  Chat — 發送訊息
// ═══════════════════════════════════════════════════════════

window.sendChatMessage = async function() {
    // 若有待送出的圖片，優先送圖片
    if (pendingImageFile) { await sendPendingImage(); return; }

    const input = document.getElementById('chatInput');
    const text  = input.value.trim();
    if (!text || (!activeChatroomId && !pendingChatInfo)) return;
    input.value = '';

    const token = localStorage.getItem('jwtToken');
    if (!await ensureActiveChatroom(token)) return;
    await flushPendingItemContext(token);

    await fetch(`${BASE_URL}/message/send`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
        body:    JSON.stringify({ chatroom_id: activeChatroomId, sender_id: currentUserId, message_content: text, message_type: 'text' })
    });
    await reloadCurrentChat();
};

window.uploadChatPhoto = async function(input) {
    if (!input.files[0] || (!activeChatroomId && !pendingChatInfo)) return;
    const file = input.files[0];
    input.value = '';

    const token = localStorage.getItem('jwtToken');
    if (!await ensureActiveChatroom(token)) return;
    await flushPendingItemContext(token);

    const formData = new FormData();
    formData.append('image', file);
    try {
        const up = await (await fetch(`${BASE_URL}/message/upload-image`, {
            method:  'POST',
            headers: { 'Authorization': `jwt ${token}` },
            body:    formData
        })).json();
        if (!up.success) { alert('Image upload failed'); return; }

        await fetch(`${BASE_URL}/message/send`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body:    JSON.stringify({ chatroom_id: activeChatroomId, sender_id: currentUserId, message_content: up.url, message_type: 'image' })
        });
        await reloadCurrentChat();
    } catch (err) { console.error('uploadChatPhoto error:', err); }
};

// ═══════════════════════════════════════════════════════════
//  Reserve — 申請卡片 & 回應
// ═══════════════════════════════════════════════════════════

function buildReserveCard(msg, room) {
    const data     = JSON.parse(msg.message_content || '{}');
    const isSeller = currentUserId == room.seller_id;
    const status   = data.status || 'pending';

    const badge = {
        pending:   '<span style="color:#F2994A;font-weight:700;">⏳ Pending</span>',
        accepted:  '<span style="color:#27AE60;font-weight:700;">✅ Accepted</span>',
        declined:  '<span style="color:#828282;font-weight:700;">❌ Declined</span>',
        withdrawn: '<span style="color:#828282;font-weight:700;">↩ Withdrawn</span>'
    }[status] || '';

    let actions = '';
    if (status === 'pending') {
        actions = isSeller
            ? `<div style="display:flex;gap:8px;margin-top:10px;">
                   <button type="button" onclick="respondReserve(${msg.message_id},'decline')"
                       style="flex:1;padding:8px;border:1px solid #ccc;border-radius:8px;background:white;cursor:pointer;font-weight:700;color:#666;">
                       Decline
                   </button>
                   <button type="button" onclick="respondReserve(${msg.message_id},'accept')"
                       style="flex:1;padding:8px;border:none;border-radius:8px;background:var(--primary-purple);color:white;cursor:pointer;font-weight:700;">
                       Accept ✓
                   </button>
               </div>`
            : `<button type="button" onclick="respondReserve(${msg.message_id},'withdraw')"
                   style="width:100%;margin-top:10px;padding:8px;border:1px solid #ccc;border-radius:8px;background:white;cursor:pointer;color:#666;font-weight:700;">
                   ↩ Withdraw Request
               </button>`;
    }

    const card = document.createElement('div');
    card.id    = `reserve-card-${msg.message_id}`;
    card.style.cssText = 'background:#faf8ff;border-bottom:2px solid #e0d7f5;padding:10px 20px;width:100%;';
    card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;color:#888;">📦 Reserve Request</span>
            <button type="button" onclick="toggleReserveCard(this)"
                    style="background:none;border:none;cursor:pointer;color:#aaa;font-size:16px;">▲</button>
        </div>
        <div class="reserve-card-body">
            <div style="font-weight:700;margin:6px 0;font-size:14px;">
                <a href="item_detail.html?id=${data.item_id}&type=${data.item_type}"
                   style="color:#333;text-decoration:none;">${data.item_title}</a>
            </div>
            <div style="font-size:12px;color:#555;">
                ${isSeller ? `<strong>${data.buyer_name}</strong> wants to reserve this item.`
                           : `You sent a reserve request for this item.`}
            </div>
            <div style="margin-top:6px;">${badge}</div>
            ${actions}
        </div>`;
    return card;
}

window.toggleReserveCard = function(btn) {
    const body      = btn.closest('div').nextElementSibling;
    const collapsed = body.style.display === 'none';
    body.style.display = collapsed ? '' : 'none';
    btn.textContent    = collapsed ? '▲' : '▼';
};

window.respondReserve = async function(messageId, action) {
    const token = localStorage.getItem('jwtToken');
    try {
        const res  = await fetch(`${BASE_URL}/chatroom/reserve/respond`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body:    JSON.stringify({ message_id: messageId, action, responder_id: currentUserId })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);
        await reloadCurrentChat();   // 不再用 room.click()，避免事件冒泡
    } catch (err) { alert('Action failed: ' + err.message); }
};