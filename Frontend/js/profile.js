const BASE_USER_URL = 'http://127.0.0.1:3000/api/user';
const BASE_URL      = 'http://127.0.0.1:3000'; // 🌟 修正1：拔掉多餘的 /api，讓聊天室歷史紀錄重見天日！

const currentUser   = JSON.parse(localStorage.getItem('currentUser')) || {};
const currentUserId = currentUser.id || currentUser.user_id || currentUser._id;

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

    const chatPhotoIcon = document.getElementById('chatPhotoIcon');
    if (chatPhotoIcon) {
        chatPhotoIcon.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            document.getElementById('chatPhoto').click();
        });
    }
    
    const chatPhoto = document.getElementById('chatPhoto');
    if (chatPhoto) {
        chatPhoto.addEventListener('change', (e) => {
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
    }

    const chatImgCancelBtn = document.getElementById('chatImgCancelBtn');
    if (chatImgCancelBtn) chatImgCancelBtn.addEventListener('click', clearImagePreview);

    const chatSendBtn = document.getElementById('chatSendBtn');
    if (chatSendBtn) {
        chatSendBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            try { await sendChatMessage(); } catch (err) { console.error('Chat send error:', err); }
        });
    }
    
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
        chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
        });
    }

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
    if (ctx && (window.location.hash === '#chat' || window.location.hash === '#chatroom')) {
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
    
    const targetTab = document.getElementById(tabName);
    if (targetTab) targetTab.classList.add('active');
    
    if (evt) evt.currentTarget.classList.add('active');
    else {
        const btn = document.querySelector(`.tab-btn[onclick*="${tabName}"]`);
        if (btn) btn.classList.add('active');
    }
};

// —————  Profile — 載入個人資料 —————
async function loadUserProfile() {
    try {
        // 🚨 嚴謹邏輯 1：如果發現沒有自己的 ID，代表登入狀態異常，踢回登入頁
        if (!currentUserId) {
            alert("Login session expired. Please log in again.");
            window.location.href = "auth.html";
            return;
        }

        const token = localStorage.getItem('jwtToken');
        const res   = await fetch(`${BASE_USER_URL}/${currentUserId}`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        
        if (!res.ok) throw new Error("Failed to fetch user data");
        const u = await res.json();

        const finalAvatar = u.avatar_url || 'https://via.placeholder.com/140';
        if (document.getElementById('sideAvatar')) document.getElementById('sideAvatar').src = finalAvatar;
        if (document.getElementById('sideNickname')) document.getElementById('sideNickname').innerText = u.nickname || u.username || 'User';
        if (document.getElementById('sideBio')) document.getElementById('sideBio').innerText = u.bio || 'This user has no bio yet.';
        if (document.getElementById('sideRating')) document.getElementById('sideRating').innerText = `⭐ ${u.avg_rating || '0.0'}`;

        
        const score = (u.credit_score !== null && u.credit_score !== undefined) ? u.credit_score : 100;
        const csEl = document.getElementById('sideCredit');
        if (csEl) {
            csEl.innerText = `${score}/100`;
            csEl.style.color = score >= 90 ? '#28A745' : (score >= 60 ? '#F2994A' : '#e74c3c');
        }

        if (document.getElementById('setNickname')) document.getElementById('setNickname').value = u.nickname || '';
        if (document.getElementById('setRealName')) document.getElementById('setRealName').value = u.username || '';
        if (document.getElementById('setBio')) document.getElementById('setBio').value = u.bio || '';
        if (document.getElementById('editAvatarPreview')) document.getElementById('editAvatarPreview').src = finalAvatar;
        if (document.getElementById('setStudentID') && u.email) {
            document.getElementById('setStudentID').value = u.email.split('@')[0];
        }

        window.currentUserEmail = u.email;
        window.currentUserPhone = u.phone;

        loadMyCreditRecord();

    } catch (error) {
        console.error("載入個人資料失敗:", error);
        const csEl = document.getElementById('sideCredit');
        if (csEl) {
            csEl.innerText = "N/A";
            csEl.style.color = "#888";
        }
    }
}

// ————— Listings — 我的刊登 —————
async function loadMyListings() {
    const activeGrid   = document.getElementById('myListingsGrid');
    const rentingGrid  = document.getElementById('myRentingGrid');
    const reservedGrid = document.getElementById('myReservedGrid');
    const isoGrid      = document.getElementById('myISOGrid');
    if (!activeGrid) return;
    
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

        [[buckets.active, activeGrid], [buckets.renting, rentingGrid], [buckets.reserved, reservedGrid]]
            .forEach(([list, grid]) => {
                if (list.length === 0) { grid.innerHTML = EMPTY; return; }
                list.forEach(item => {
                    const badge  = item.item_type === 'sale' ? 'sale' : 'rent';
                    
                    let imgSrc = 'https://via.placeholder.com/300x300?text=No+Image';
                    if (item.image_url) {
                        imgSrc = item.image_url.startsWith('http') ? item.image_url : `http://127.0.0.1:3000/uploads/${item.image_url.replace(/^\//, '')}`;
                    }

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
        if (activeGrid) activeGrid.innerHTML = '<p style="color:red;grid-column:1/-1">Failed to load listings.</p>';
    }
}

// ═══════════════════════════════════════════════════════════
//  History — 交易紀錄 
// ═══════════════════════════════════════════════════════════

async function loadHistoryAndRatings() {
    const list = document.getElementById('historyList');
    if (!list) return;
    
    list.innerHTML = '<p>Loading history...</p>';
    try {
        const token   = localStorage.getItem('jwtToken');
        const res     = await fetch(`${BASE_USER_URL}/${currentUserId}/ratings`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        
        const responseData = await res.json();
        const ratings = responseData.data || []; 
        
        list.innerHTML = '';

        if (ratings.length === 0) {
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
                                <div style="font-size:12px;color:#888;">${r.rating_time ? new Date(r.rating_time).toLocaleDateString() : ''}</div>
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
        console.error(e);
    }
}

// ═══════════════════════════════════════════════════════════
//  Settings — 儲存設定
// ═══════════════════════════════════════════════════════════

window.saveSettings = async function() {
    const nickname = document.getElementById('setNickname') ? document.getElementById('setNickname').value : '';
    const username = document.getElementById('setRealName') ? document.getElementById('setRealName').value : '';
    const bio = document.getElementById('setBio') ? document.getElementById('setBio').value : '';
    
    const avatarPreview = document.getElementById('editAvatarPreview');
    const avatar_url = avatarPreview ? avatarPreview.src : '';

    try {
        const token = localStorage.getItem("jwtToken");
        if (!token) {
            alert("Please log in to update your profile.");
            return;
        }

        const localUser = JSON.parse(localStorage.getItem('currentUser')) || {};
        
        const safeEmail = window.currentUserEmail || localUser.email || localUser.campusEmail || `user_${currentUserId}@test.com`;
        const safePhone = window.currentUserPhone || localUser.phone || '';

        const res = await fetch(`http://127.0.0.1:3000/api/user/${currentUserId}`, {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `jwt ${token}`  
            },
            body: JSON.stringify({ 
                username: username,    
                nickname: nickname,    
                bio: bio, 
                avatar_url: avatar_url,
                email: safeEmail,
                phone: safePhone  
            })
        });

        if(res.ok) {
            localUser.nickname = nickname;
            localUser.username = username;
            localUser.bio = bio;
            localUser.avatar_url = avatar_url;
            localStorage.setItem('currentUser', JSON.stringify(localUser));

            alert("Profile Updated Successfully!");
            location.reload();
        } else {
            const errorText = await res.text();
            alert(`更新失敗！\n狀態碼: ${res.status}\n錯誤: ${errorText}`);
        }
    } catch (error) {
        alert(`連線錯誤：${error.message}`);
        console.error("Save Settings Error:", error);
    }
}

// ═══════════════════════════════════════════════════════════
//  Chat — 內部 helpers
// ═══════════════════════════════════════════════════════════

async function reloadCurrentChat() {
    if (!activeChatroomId || !activeRoomData) return;
    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/${activeChatroomId}/messages`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const data = await res.json();
    renderMessages(Array.isArray(data) ? data : (data.data || []), activeRoomData);
}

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
    const virtualUser = document.querySelector('.chat-user[data-virtual="true"]');
    if (virtualUser) virtualUser.remove();
}

function clearImagePreview() {
    pendingImageFile = null;
    document.getElementById('chatImgPreview').style.display = 'none';
    document.getElementById('chatInput').style.display      = '';
    document.getElementById('chatImgPreviewThumb').removeAttribute('src');
    document.getElementById('chatImgPreviewName').textContent = '';
    document.getElementById('chatInput').focus();
}

async function sendPendingImage() {
    if (!pendingImageFile || (!activeChatroomId && !pendingChatInfo)) return;

    const file = pendingImageFile;
    clearImagePreview(); 

    const token = localStorage.getItem('jwtToken');
    try {
        if (!await ensureActiveChatroom(token)) return;
        await flushPendingItemContext(token);

        const formData = new FormData();
        formData.append('image', file);

        const upRes = await fetch(`${BASE_URL}/message/upload-image`, {
            method:  'POST',
            headers: { 'Authorization': `jwt ${token}` },
            body:    formData
        });
        const up = await upRes.json();
        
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

    // 判斷對方是誰 (要檢舉的對象)
    const isSeller = room.seller_id == currentUserId;
    const targetUserId = isSeller ? room.buyer_id : room.seller_id;
    const nick = isSeller
        ? (room.buyer_nickname  || `User #${room.buyer_id}`)
        : (room.seller_nickname || `User #${room.seller_id}`);
        
    // 🌟 修正2：呼叫 openReportModal，並且傳入對方 ID
    document.getElementById('hubChatHeader').innerHTML = `
        <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
            <div><strong>${nick}</strong></div>
            <button onclick="openReportModal(${targetUserId})" 
                    style="background:#ff4d4f; color:white; border:none; padding:6px 12px; border-radius:8px; cursor:pointer; font-weight:bold; font-size:12px; transition:0.2s;">
                <i class="fas fa-exclamation-triangle"></i> Report
            </button>
        </div>`;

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

        if (msg.message_type === 'item_context') {
            const d = JSON.parse(msg.message_content || '{}');
            body.appendChild(buildItemContextCard(d));
            return;
        }

        if (msg.message_type === 'reserve_request') { latestReserve = msg; return; }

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

    if (pendingItemContext && pendingItemContext.chatroomId == room.chatroom_id) {
        body.appendChild(buildItemContextCard(pendingItemContext));
    }

    if (latestReserve && noticeArea) noticeArea.appendChild(buildReserveCard(latestReserve, room));

    body.scrollTop = body.scrollHeight;
}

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
    }
}

function buildChatHeaderHtml(context) {
    // 🌟 修正3：抓取正確的目標 ID，讓跳轉過來的虛擬聊天室也能打開 Report 視窗！
    const targetUserId = context.seller_id;
    return `
        <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
            <div>
                <strong>${context.seller_name || 'User'}</strong>
                <a href="item_detail.html?id=${context.item_id}&type=${context.item_type}"
                   style="display:block;font-size:11px;color:var(--primary-purple);text-decoration:none;margin-top:2px;">
                    📦 ${context.item_title}${context.item_price ? '  ·  ' + context.item_price : ''}
                </a>
            </div>
            <button onclick="openReportModal(${targetUserId})" 
                    style="background:#ff4d4f; color:white; border:none; padding:6px 12px; border-radius:8px; cursor:pointer; font-weight:bold; font-size:12px; transition:0.2s;">
                <i class="fas fa-exclamation-triangle"></i> Report
            </button>
        </div>`;
}

// ═══════════════════════════════════════════════════════════
//  Chat — 發送訊息
// ═══════════════════════════════════════════════════════════

window.sendChatMessage = async function() {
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
        const upRes = await fetch(`${BASE_URL}/message/upload-image`, {
            method:  'POST',
            headers: { 'Authorization': `jwt ${token}` },
            body:    formData
        });
        const up = await upRes.json();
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
        await reloadCurrentChat();
    } catch (err) { alert('Action failed: ' + err.message); }
};

// ═══════════════════════════════════════════════════════════
//  Report — 檢舉功能 (含多圖壓縮)  // 🌟 修正4：拔除舊版衝突的 Prompt，保留最新的多圖彈窗邏輯
// ═══════════════════════════════════════════════════════════

let currentReportTargetId = null;
let reportBase64Images = []; 

window.openReportModal = function(reportedUserId) {
    currentReportTargetId = reportedUserId;
    
    // 初始化彈窗表單
    if(document.getElementById('reportReason')) document.getElementById('reportReason').value = 'Malicious Non-payment/Non-pickup';
    if(document.getElementById('reportComment')) document.getElementById('reportComment').value = '';
    if(document.getElementById('reportImagesInput')) document.getElementById('reportImagesInput').value = '';
    if(document.getElementById('reportImagePreview')) document.getElementById('reportImagePreview').innerHTML = '';
    
    reportBase64Images = [];
    
    const modal = document.getElementById('reportModal');
    if(modal) modal.style.display = 'flex';
};

window.closeReportModal = function() {
    const modal = document.getElementById('reportModal');
    if(modal) modal.style.display = 'none';
};

// 監聽檔案上傳，自動壓縮圖片並顯示預覽
const reportImgInput = document.getElementById('reportImagesInput');
if (reportImgInput) {
    reportImgInput.addEventListener('change', (e) => {
        const files = Array.from(e.target.files).slice(0, 3); 
        const previewContainer = document.getElementById('reportImagePreview');
        previewContainer.innerHTML = '';
        reportBase64Images = [];

        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const MAX_WIDTH = 800;
                    const scaleSize = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
                    canvas.width = img.width * scaleSize;
                    canvas.height = img.height * scaleSize;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    
                    const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6);
                    reportBase64Images.push(compressedBase64);
                    
                    const previewImg = document.createElement('img');
                    previewImg.src = compressedBase64;
                    previewImg.style.cssText = "width:60px; height:60px; object-fit:cover; border-radius:6px; border:1px solid #ccc;";
                    previewContainer.appendChild(previewImg);
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    });
}

// 收集資料並送出給後端
window.submitReportData = async function() {
    const reason = document.getElementById('reportReason').value;
    const comment = document.getElementById('reportComment').value.trim();
    
    if (!comment) {
        alert("Please provide details for your report.");
        return;
    }

    const token = localStorage.getItem('jwtToken');
    try {
        const res = await fetch(`${BASE_USER_URL}/report`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `jwt ${token}` 
            },
            body: JSON.stringify({
                reporter_id: currentUserId,
                reported_user_id: currentReportTargetId,
                transaction_id: null, 
                reason: reason,
                comment: comment,
                images: reportBase64Images 
            })
        });
        
        const data = await res.json();
        if (data.success) {
            alert("✅ Report submitted! Admins will review it and the evidence soon.");
            closeReportModal();
        } else {
            alert("❌ Failed to report: " + data.message);
        }
    } catch (e) {
        console.error("Report error:", e);
        alert("An error occurred while submitting the report.");
    }
};

// ═══════════════════════════════════════════════════════════
//  Credit Record — 信用與違規紀錄
// ═══════════════════════════════════════════════════════════
async function loadMyCreditRecord() {
    const list = document.getElementById('myCreditHistoryList');
    if (!list) return;

    try {
        const token = localStorage.getItem('jwtToken');
        // 注意這裡：用 BASE_USER_URL 和 currentUserId
        const res = await fetch(`${BASE_USER_URL}/${currentUserId}/violations`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        const data = await res.json();

        if (data.success) {
            const violations = data.data;

            // 🌟 情境一：沒有違規紀錄 (滿分表揚)
            if (violations.length === 0) {
                list.innerHTML = `
                    <div style="text-align:center; padding:40px; background:#f0edfa; border-radius:15px; margin-top:10px;">
                        <div style="font-size:40px; margin-bottom:10px;">✨</div>
                        <div style="font-size:18px; font-weight:900; color:var(--primary-purple);">Perfect Record!</div>
                        <div style="color:#666; margin-top:5px; font-size:14px;">You follow all community guidelines and have an excellent credit history.</div>
                    </div>`;
                return;
            }

            // 🌟 情境二：有違規紀錄 (條列扣分原因與日期)
            const penaltyMap = {
                'Prohibited Items': 10, 'Counterfeits & Infringement': 15,
                'Misleading Descriptions': 10, 'Keyword Spamming': 10,
                'Directing Offline Transactions': 15, 'Malicious Non-payment/Non-pickup': 20,
                'Duplicate Listings': 10, 'Inaccurate Pricing': 20,
                'Verbal Abuse': 20, 'Spammin': 15, 'Retaliatory Ratings': 15,
                'Phishing Links': 25, 'Suspicious Accounts': 15, 'Other': 5
            };

            list.innerHTML = violations.map(v => {
                const pts = penaltyMap[v.reason] || 10;
                const dateStr = new Date(v.reported_time).toLocaleDateString();
                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:15px; border:1px solid #eee; border-radius:12px; margin-bottom:12px; background:#fff;">
                        <div>
                            <div style="font-weight:700; color:#333; margin-bottom:4px;">${v.reason}</div>
                            <div style="font-size:12px; color:#888;"><i class="far fa-calendar-alt"></i> ${dateStr}</div>
                        </div>
                        <div style="color:#e74c3c; font-weight:900; background:#fdeded; padding:6px 12px; border-radius:8px;">
                            -${pts} pts
                        </div>
                    </div>`;
            }).join('');
        }
    } catch (e) {
        console.error("Credit Record Error:", e);
        list.innerHTML = '<p style="color:red;">Failed to load credit history.</p>';
    }
}