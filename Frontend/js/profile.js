function showConfirmModal(message, onConfirm) {
    const modal      = document.getElementById('confirmModal');
    const msg        = document.getElementById('confirmModalMsg');
    const okBtn      = document.getElementById('confirmModalOk');
    const cancelBtn  = document.getElementById('confirmModalCancel');

    msg.textContent      = message;
    modal.style.display  = 'flex';

    const close = () => { modal.style.display = 'none'; };

    const handleOk = () => { close(); onConfirm(); okBtn.removeEventListener('click', handleOk); cancelBtn.removeEventListener('click', handleCancel); };
    const handleCancel = () => { close(); okBtn.removeEventListener('click', handleOk); cancelBtn.removeEventListener('click', handleCancel); };

    okBtn.addEventListener('click', handleOk);
    cancelBtn.addEventListener('click', handleCancel);
    modal.addEventListener('click', e => { if (e.target === modal) handleCancel(); }, { once: true });
}

const BASE_USER_URL = 'http://127.0.0.1:3000/api/user';
const BASE_URL      = 'http://127.0.0.1:3000';

const currentUser   = JSON.parse(localStorage.getItem('currentUser')) || {};
const currentUserId = currentUser.id || currentUser.user_id || currentUser._id;

// ── Chat state
let loadedBuckets = { active: [], renting: [], reserved: [], iso: [] };
let activeChatroomId  = null;
let activeRoomData    = null;
let loadedRooms       = [];
let pendingChatInfo   = null;
let pendingItemContext = null;
let pendingImageFile  = null;
let activeReserves    = [];   // 所有進行中的交易訊息

// ————— DOMContentLoaded —————
document.addEventListener('DOMContentLoaded', async () => {
    const searchInput = document.getElementById('profileSearch');
    if (searchInput) {
        searchInput.placeholder = 'Search my listings...';
        searchInput.disabled    = false;
        searchInput.style.opacity = '1';
    }

    await Promise.all([
        loadUserProfile().catch(e       => console.error('Profile load failed:', e)),
        loadMyListings().catch(e        => console.error('Listings load failed:', e)),
        loadHistoryAndRatings().catch(e => console.error('History load failed:', e)),
        loadReviews().catch(e           => console.error('Reviews load failed:', e)),
        loadChatrooms().catch(e         => console.error('Chatrooms load failed:', e)),
    ]);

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

    const openRoomId = sessionStorage.getItem('openChatroomId');
    if (openRoomId && window.location.hash === '#chat') {
        sessionStorage.removeItem('openChatroomId');
        const target = loadedRooms.find(r => String(r.chatroom_id) === openRoomId);
        if (target) await openChatroom(target);
    }

    window.jumpToChatroom = async function(chatroomId) {
        switchTab(null, 'chat');
        const target = loadedRooms.find(r => String(r.chatroom_id) === String(chatroomId));
        if (target) {
            await openChatroom(target);
        } else {
            await loadChatrooms();
            const t2 = loadedRooms.find(r => String(r.chatroom_id) === String(chatroomId));
            if (t2) await openChatroom(t2);
        }
    };

    const profileSearchInput = document.getElementById('profileSearch');
    if (profileSearchInput) {
        profileSearchInput.addEventListener('input', (e) => {
            const val      = e.target.value;
            const activeTabEl = document.querySelector('.tab-content.active');
            const activeTab   = activeTabEl ? activeTabEl.id : '';

            if (activeTab === 'chat') {
                renderChatList();  
            } else if (activeTab === 'listings') {
                renderListings(val);
            }
        });
    }
});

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

    // ── 根據 tab 更新搜尋框狀態 ──
    const searchInput = document.getElementById('profileSearch');
    if (searchInput) {
        searchInput.value = '';
        const searchableTabs = { listings: 'Search my listings...', chat: 'Search conversations...' };
        if (searchableTabs[tabName]) {
            searchInput.placeholder   = searchableTabs[tabName];
            searchInput.style.opacity = '1';
            searchInput.disabled      = false;
        } else {
            searchInput.placeholder   = '';
            searchInput.style.opacity = '0.35';
            searchInput.disabled      = true;
        }
    }
};

// —————  Profile — 載入個人資料 —————
async function loadUserProfile() {
    try {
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

        // 🌟 嚴謹的信用分數更新邏輯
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

        // 載入信用紀錄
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

// ————— Listings  —————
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
        if (!res.ok) throw new Error("Unauthorized");
        const items = (await res.json()).data || [];

        loadedBuckets = { active: [], renting: [], reserved: [], iso: [] };
        items.forEach(item => {
            if (item.item_type === 'wanted' || item.item_type === 'wanted_rent') {
                if ((item.status || '').toLowerCase() === 'completed') return;
                loadedBuckets.iso.push(item);
                return;
            }
            const s = (item.status || '').toLowerCase();
            if (s === 'completed') return;
            if (s === 'renting')       loadedBuckets.renting.push(item);
            else if (s === 'reserved') loadedBuckets.reserved.push(item);
            else                       loadedBuckets.active.push(item);
        });

        renderListings('');
    } catch (e) {
        console.error(e);
        if (activeGrid) activeGrid.innerHTML = '<p style="color:red;grid-column:1/-1">Failed to load listings.</p>';
    }
}

function renderListings(searchQuery) {
    const q            = (searchQuery || '').toLowerCase().trim();
    const activeGrid   = document.getElementById('myListingsGrid');
    const rentingGrid  = document.getElementById('myRentingGrid');
    const reservedGrid = document.getElementById('myReservedGrid');
    const isoGrid      = document.getElementById('myISOGrid');
    if (!activeGrid) return;

    const EMPTY = '<p style="grid-column:1/-1;color:#888;">No items in this section.</p>';

    // ── 一般商品（active / renting / reserved）──
    [[loadedBuckets.active, activeGrid], [loadedBuckets.renting, rentingGrid], [loadedBuckets.reserved, reservedGrid]]
        .forEach(([list, grid]) => {
            const filtered = q ? list.filter(item => item.title.toLowerCase().includes(q)) : list;
            if (filtered.length === 0) { grid.innerHTML = EMPTY; return; }

            grid.innerHTML = '';
            filtered.forEach(item => {
                const badge  = item.item_type === 'sale' ? 'sale' : 'rent';
                let imgSrc   = 'https://via.placeholder.com/300x300?text=No+Image';
                const target = item.image_url || item.first_image;
                if (target) {
                    imgSrc = target.startsWith('http')
                        ? target
                        : `http://127.0.0.1:3000/uploads/${target.replace(/^\//, '')}`;
                }
                grid.innerHTML += `
                    <div style="border:1px solid #eee;padding:15px;border-radius:15px;background:#fff;
                                position:relative;display:flex;flex-direction:column;">
                        <span class="type-badge ${badge}">${item.item_type}</span>
                        <div style="height:150px;background:#f5f5f7;border-radius:10px;margin-bottom:12px;overflow:hidden;">
                            <img src="${imgSrc}" style="width:100%;height:100%;object-fit:cover;"
                                 onerror="this.onerror=null;this.src='https://via.placeholder.com/300x300?text=No+Image';">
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

    // ── ISO 商品 ──
    const filteredISO = q
        ? loadedBuckets.iso.filter(item => item.title.toLowerCase().includes(q))
        : loadedBuckets.iso;

    if (filteredISO.length === 0) {
        isoGrid.innerHTML = EMPTY;
    } else {
        isoGrid.innerHTML = '';
        filteredISO.forEach(item => {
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
                        <a href="edit-item.html?id=${item.item_id}&type=${item.item_type}" class="iso-card-edit">Edit</a>
                    </div>
                </div>`;
        });
    }
}

// ————— History —————

let allTransactions = [];
let currentHistoryRole = 'buyer';

async function loadHistoryAndRatings() {
    const list = document.getElementById('historyList');
    if (!list) return;
    list.innerHTML = '<p>Loading...</p>';
    try {
        const token = localStorage.getItem('jwtToken');
        const res   = await fetch(`${BASE_USER_URL}/${currentUserId}/transactions`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        if (!res.ok) throw new Error("Unauthorized");
        allTransactions = (await res.json()).data || [];
        renderHistory('buyer');
    } catch (e) {
        console.error(e);
        if (list) list.innerHTML = '<p style="color:red;">Failed to load history.</p>';
    }
}

window.switchHistoryRole = function(role) {
    currentHistoryRole = role;
    const active   = 'background:var(--primary-purple);color:white;border:none;';
    const inactive = 'background:white;color:#666;border:1px solid #ccc;';
    document.getElementById('historyBuyerBtn').style.cssText  += role === 'buyer'  ? active : inactive;
    document.getElementById('historySellerBtn').style.cssText += role === 'seller' ? active : inactive;
    renderHistory(role);
};

function renderHistory(role) {
    const list = document.getElementById('historyList');
    const filtered = allTransactions.filter(t =>
        role === 'buyer' ? String(t.buyer_id) === String(currentUserId)
                         : String(t.seller_id) === String(currentUserId)
    );

    if (filtered.length === 0) {
        list.innerHTML = '<p style="color:#888;">No transactions in this category.</p>';
        return;
    }

    const typeBadge = {
        sale:     { label: 'BUY',      bg: '#7c3aed', color: '#fff' },
        giveaway: { label: 'GIVEAWAY', bg: '#16a34a', color: '#fff' },
        rent:     { label: 'RENT',     bg: '#2563eb', color: '#fff' },
        wanted:   { label: 'ISO',      bg: '#ea580c', color: '#fff' }
    };
    const statusBadge = {
        pending:   { label: 'Pending',   color: '#888'   },
        confirmed: { label: 'Confirmed', color: '#2563eb' },
        completed: { label: 'Completed', color: '#16a34a' },
        cancelled: { label: 'Cancelled', color: '#dc2626' }
    };

    list.innerHTML = filtered.map(t => {
        const tb  = typeBadge[t.transaction_type]  || { label: t.transaction_type, bg: '#aaa', color: '#fff' };
        const sb  = statusBadge[t.status] || { label: t.status, color: '#888' };
        const otherName = role === 'buyer' ? t.seller_name : t.buyer_name;
        const otherLabel = role === 'buyer' ? 'Seller' : 'Buyer';
        const date = t.created_at ? new Date(t.created_at).toLocaleDateString('en-US', { year:'numeric', month:'short', day:'numeric' }) : '';
        const price = Number(t.final_price) > 0 ? `$${Number(t.final_price).toLocaleString()}` : (t.transaction_type === 'giveaway' ? 'FREE' : '—');

        const canReview   = t.status === 'completed' && !t.has_reviewed;
        const canEdit     = t.status === 'completed' && t.has_reviewed;
        const otherUserId = role === 'buyer' ? t.seller_id : t.buyer_id;

        return `
        <div style="background:#fff;border:1px solid #eee;border-radius:14px;padding:18px 20px;
                    margin-bottom:14px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;">
                <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0;">
                    <span style="background:${tb.bg};color:${tb.color};font-size:11px;font-weight:800;
                                 padding:3px 10px;border-radius:20px;white-space:nowrap;">${tb.label}</span>
                    <span style="font-weight:800;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                        ${t.item_name || 'Unknown Item'}
                    </span>
                </div>
                <span style="color:${sb.color};font-weight:700;font-size:13px;white-space:nowrap;">● ${sb.label}</span>
            </div>
            <div style="margin-top:8px;font-size:13px;color:#666;display:flex;gap:20px;flex-wrap:wrap;">
                <span>${otherLabel}: <strong>${otherName || 'Unknown'}</strong></span>
                <span>${price}</span>
                <span style="margin-left:auto;color:#aaa;">${date}</span>
            </div>
            ${canReview ? `
            <div style="margin-top:12px;text-align:right;">
                <button onclick="openReviewModal(${t.transaction_id}, ${otherUserId}, '${(otherName||'').replace(/'/g,"\\'")}', '${(t.item_name||'').replace(/'/g,"\\'")}', '${role}')"
                    style="padding:7px 18px;background:var(--primary-purple);color:white;border:none;
                           border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;">
                    Leave a Review
                </button>
            </div>` : (canEdit ? `
            <div style="margin-top:10px;text-align:right;">
                <button onclick="openEditReviewModal(${t.my_rating_id}, ${t.my_rating_score}, '${(t.my_rating_comment||'').replace(/'/g,"\\'")}', ${otherUserId}, '${(otherName||'').replace(/'/g,"\\'")}', '${(t.item_name||'').replace(/'/g,"\\'")}', '${role}')"
                    style="padding:7px 18px;background:white;color:var(--primary-purple);border:1.5px solid var(--primary-purple);
                           border-radius:8px;cursor:pointer;font-weight:700;font-size:13px;">
                    Edit Review
                </button>
            </div>` : '')}
        </div>`;
    }).join('');
}

// ————— Reviews —————

let allReviews = [];

async function loadReviews() {
    const list = document.getElementById('reviewsList');
    if (!list) return;
    list.innerHTML = '<p>Loading...</p>';
    try {
        const token = localStorage.getItem('jwtToken');
        const res   = await fetch(`${BASE_USER_URL}/${currentUserId}/reviews`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        if (!res.ok) throw new Error("Unauthorized");
        allReviews = (await res.json()).data || [];
        renderReviews('buyer');
    } catch (e) {
        console.error(e);
        if (list) list.innerHTML = '<p style="color:red;">Failed to load reviews.</p>';
    }
}

window.switchReviewRole = function(role) {
    const active   = 'background:var(--primary-purple);color:white;border:none;';
    const inactive = 'background:white;color:#666;border:1px solid #ccc;';
    document.getElementById('reviewBuyerBtn').style.cssText  += role === 'buyer'  ? active : inactive;
    document.getElementById('reviewSellerBtn').style.cssText += role === 'seller' ? active : inactive;
    renderReviews(role);
};

function renderReviews(role) {
    const list = document.getElementById('reviewsList');
    const filtered = allReviews.filter(r => r.my_role === role);

    if (filtered.length === 0) {
        list.innerHTML = '<p style="color:#888;">No reviews in this category yet.</p>';
        return;
    }

    list.innerHTML = filtered.map(r => {
        const stars = Array.from({length: 5}, (_, i) =>
            `<span style="color:${i < r.score ? '#FF9800' : '#ddd'};font-size:18px;">★</span>`
        ).join('');
        const date    = r.rating_time ? new Date(r.rating_time).toLocaleDateString('en-US', { year:'numeric', month:'short', day:'numeric' }) : '';
        const initial = (r.rater_name || 'U').charAt(0).toUpperCase();
        const avatarHtml = r.rater_avatar
            ? `<img src="${r.rater_avatar}" alt="${initial}"
                    style="width:36px;height:36px;border-radius:50%;object-fit:cover;flex-shrink:0;"
                    onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div style="display:none;width:36px;height:36px;background:#8367C7;color:white;border-radius:50%;
                           align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;">${initial}</div>`
            : `<div style="width:36px;height:36px;background:#8367C7;color:white;border-radius:50%;
                           display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;">${initial}</div>`;

        return `
        <div style="background:#fff;border:1px solid #eee;border-radius:14px;padding:18px 20px;
                    margin-bottom:14px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <div style="display:flex;align-items:center;gap:10px;">
                    ${avatarHtml}
                    <div>
                        <div style="font-weight:800;font-size:14px;">${r.rater_name || 'Anonymous'}</div>
                        <div style="font-size:11px;color:#aaa;">${r.item_name || ''} · ${date}</div>
                    </div>
                </div>
                <div>${stars}</div>
            </div>
            <div style="font-size:13px;color:#555;line-height:1.6;padding:8px 10px;
                        background:#fafafa;border-radius:8px;font-style:italic;">
                "${r.comment || 'No comment provided.'}"
            </div>
        </div>`;
    }).join('');
}

// ————— Settings —————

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

// ————— Chat —————

async function reloadCurrentChat() {
    if (!activeChatroomId || !activeRoomData) return;
    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/${activeChatroomId}/messages?userId=${currentUserId}`, {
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

async function loadChatrooms() {
    const token = localStorage.getItem('jwtToken');

    const [roomsRes, unreadRes] = await Promise.all([
        fetch(`${BASE_URL}/chatroom/list/${currentUserId}`, {
            headers: { 'Authorization': `jwt ${token}` }
        }),
        fetch(`${BASE_URL}/message/unread/${currentUserId}`, {
            headers: { 'Authorization': `jwt ${token}` }
        })
    ]);

    if (!roomsRes.ok) throw new Error("Unauthorized");
    const roomsData = await roomsRes.json();
    loadedRooms = Array.isArray(roomsData) ? roomsData : (roomsData.data || []);

    const unreadMap = {};
    if (unreadRes.ok) {
        const unreadData = await unreadRes.json();
        const list = Array.isArray(unreadData) ? unreadData : (unreadData.data || []);
        list.forEach(r => { unreadMap[r.chatroom_id] = r.unread_count; });
    }

    renderChatList(unreadMap);
}

function renderChatList(unreadMap = {}) {
    const chatList = document.getElementById('chatList');
    chatList.innerHTML = '';
    if (loadedRooms.length === 0) {
        chatList.innerHTML = '<p style="padding:15px;color:#888;font-size:13px;">No conversations yet.</p>';
        return;
    }

    const searchVal = (document.getElementById('profileSearch')?.value || '').toLowerCase();

    const filtered = searchVal
        ? loadedRooms.filter(room => {
            const nick = room.seller_id == currentUserId
                ? (room.buyer_nickname  || '')
                : (room.seller_nickname || '');
            return nick.toLowerCase().includes(searchVal);
        })
        : loadedRooms;

    filtered.forEach(room => {
        const nick = room.seller_id == currentUserId
            ? (room.buyer_nickname  || `User #${room.buyer_id}`)
            : (room.seller_nickname || `User #${room.seller_id}`);
        const avatar = room.seller_id == currentUserId
            ? room.buyer_avatar
            : room.seller_avatar;

        const unread = unreadMap[room.chatroom_id] || 0;

        const div = document.createElement('div');
        div.className          = 'chat-user';
        div.dataset.chatroomId = room.chatroom_id;

        const avatarHtml = avatar
            ? `<img src="${avatar}" alt="${nick}"
                    style="width:40px;height:40px;border-radius:50%;object-fit:cover;
                           margin-right:10px;flex-shrink:0;"
                    onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div style="display:none;width:40px;height:40px;border-radius:50%;background:#8367C7;
                           color:white;align-items:center;justify-content:center;font-weight:bold;
                           margin-right:10px;flex-shrink:0;">
                   ${nick.charAt(0).toUpperCase()}
               </div>`
            : `<div style="width:40px;height:40px;border-radius:50%;background:#8367C7;color:white;
                           display:flex;align-items:center;justify-content:center;font-weight:bold;
                           margin-right:10px;flex-shrink:0;">
                   ${nick.charAt(0).toUpperCase()}
               </div>`;

        const unreadBadge = unread > 0
            ? `<span style="background:#e74c3c;color:white;border-radius:50%;font-size:11px;
                             font-weight:700;padding:1px 6px;min-width:18px;text-align:center;
                             margin-left:auto;flex-shrink:0;">${unread}</span>`
            : '';

        div.innerHTML = `
            ${avatarHtml}
            <div style="overflow:hidden;flex:1;min-width:0;">
                <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${nick}
                </div>
            </div>
            ${unreadBadge}`;

        div.addEventListener('click', () => openChatroom(room));
        chatList.appendChild(div);
    });
}

async function openChatroom(room) {
    removeVirtualChatroomEntry();
    activeChatroomId = room.chatroom_id;
    activeRoomData   = room;
    pendingChatInfo  = null;
    if (pendingItemContext && pendingItemContext.chatroomId != room.chatroom_id) pendingItemContext = null;

    document.querySelectorAll('.chat-user').forEach(el =>
        el.classList.toggle('active', el.dataset.chatroomId == room.chatroom_id));

    const isCurrentUserSeller = room.seller_id == currentUserId;
    const nick     = isCurrentUserSeller
        ? (room.buyer_nickname  || `User #${room.buyer_id}`)
        : (room.seller_nickname || `User #${room.seller_id}`);
    const otherId  = isCurrentUserSeller ? room.buyer_id : room.seller_id;

    // 🌟 完美融合：隊友的 TradeBadge + 你的 Report 按鈕 + 點擊名字跳轉主頁！
    document.getElementById('hubChatHeader').innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;width:100%;">
            <div>
                <a href="user_profile.html?id=${otherId}"
                   style="font-weight:700;color:inherit;text-decoration:none;"
                   onmouseover="this.style.textDecoration='underline'"
                   onmouseout="this.style.textDecoration='none'">${nick}</a>
            </div>
            <div style="display:flex; align-items:center; gap: 10px;">
                <div id="chatHeaderTradeBadge"></div>
                <button onclick="openReportModal(${otherId})" 
                        style="background:#ff4d4f; color:white; border:none; padding:6px 12px; border-radius:8px; cursor:pointer; font-weight:bold; font-size:12px; transition:0.2s;">
                    <i class="fas fa-exclamation-triangle"></i> Report
                </button>
            </div>
        </div>`;

    const token = localStorage.getItem('jwtToken');
    const res   = await fetch(`${BASE_URL}/chatroom/${room.chatroom_id}/messages?userId=${currentUserId}`, {
        headers: { 'Authorization': `jwt ${token}` }
    });
    const data = await res.json();
    renderMessages(Array.isArray(data) ? data : (data.data || []), room);

    try {
        const unreadRes = await fetch(`${BASE_URL}/message/unread/${currentUserId}`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        if (unreadRes.ok) {
            const unreadData = await unreadRes.json();
            const list = Array.isArray(unreadData) ? unreadData : (unreadData.data || []);
            const unreadMap = {};
            list.forEach(r => { unreadMap[r.chatroom_id] = r.unread_count; });
            renderChatList(unreadMap);
        }
    } catch (e) { /* non-critical */ }
}

function renderMessages(msgs, room) {
    const body       = document.getElementById('hubChatBody');
    const noticeArea = document.getElementById('hubReserveNotice');
    body.innerHTML = '';
    if (noticeArea) noticeArea.innerHTML = '';

    activeReserves = [];   // 重置進行中交易清單

    msgs.forEach(msg => {
        const isMe = msg.sender_id == currentUserId;

        if (msg.message_type === 'item_context') {
            const d = JSON.parse(msg.message_content || '{}');
            body.appendChild(buildItemContextCard(d));
            return;
        }

        if (msg.message_type === 'reserve_request') {
            const d = JSON.parse(msg.message_content || '{}');
            const terminated = ['withdrawn', 'declined', 'transaction_cancelled'];
            if (terminated.includes(d.status)) {
                body.appendChild(buildReserveStatusMessage(d));
            } else if (d.status === 'transaction_completed') {
                const dismissed = JSON.parse(localStorage.getItem('dismissedCompleteCards') || '[]');
                if (!dismissed.includes(String(msg.message_id))) {
                    activeReserves.push(msg);
                }
            } else {
                activeReserves.push(msg);
            }
            return;
        }

        const wrapper = document.createElement('div');
        wrapper.className = `msg-wrapper ${isMe ? 'me' : 'other'}`;
        const bubble = document.createElement('div');
        bubble.className = 'msg-bubble';

        if (msg.message_type === 'image') {
            const img = document.createElement('img');
            let imgSrc = msg.message_content;
            if (imgSrc && !imgSrc.startsWith('http')) {
                imgSrc = `http://127.0.0.1:3000/uploads/${imgSrc.replace(/^\/?(uploads\/)?/, '')}`;
            }
            img.src = imgSrc;
            img.alt = 'Shared Image';
            img.style.maxWidth   = '100%';
            img.style.maxHeight  = '200px';
            img.style.borderRadius = '8px';
            img.style.cursor     = 'zoom-in';
            img.style.marginTop  = '5px';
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

    renderTradeArea(activeReserves, room);

    body.scrollTop = body.scrollHeight;
}

// ── 渲染交易區（徽章 + 卡片）────────────────────────────────
function renderTradeArea(reserves, room) {
    const noticeArea = document.getElementById('hubReserveNotice');
    const badge      = document.getElementById('chatHeaderTradeBadge');
    if (!noticeArea) return;

    noticeArea.innerHTML = '';

    if (reserves.length === 0) {
        if (badge) badge.innerHTML = '';
        return;
    }

    if (reserves.length === 1) {
        if (badge) badge.innerHTML = '';
    } else {
        if (badge) {
            badge.innerHTML = `
                <button onclick="toggleTradeDropdown()"
                    style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.5);
                           color:white;padding:4px 12px;border-radius:20px;cursor:pointer;
                           font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;
                           white-space:nowrap;">
                    <span style="background:white;color:var(--primary-purple);border-radius:50%;
                                 width:18px;height:18px;display:inline-flex;align-items:center;
                                 justify-content:center;font-size:11px;font-weight:900;flex-shrink:0;">
                        ${reserves.length}
                    </span>
                    Active Trades ▾
                </button>`;
        }
    }

    noticeArea.appendChild(buildReserveCard(reserves[0], room));
}

// ── 切換下拉清單 ──────────────────────────────────────────────
window.toggleTradeDropdown = function() {
    const noticeArea = document.getElementById('hubReserveNotice');
    if (!noticeArea || !activeRoomData) return;

    if (document.getElementById('tradeDropdown')) {
        noticeArea.innerHTML = '';
        if (activeReserves.length > 0) {
            noticeArea.appendChild(buildReserveCard(activeReserves[0], activeRoomData));
        }
        return;
    }

    const statusMeta = {
        pending:              { icon: '⏳', label: 'Pending',    color: '#F2994A' },
        accepted:             { icon: '✅', label: 'Accepted',   color: '#27AE60' },
        rental_started:       { icon: '🔑', label: 'Renting',    color: '#2F80ED' },
        transaction_completed:{ icon: '🎉', label: 'Completed',  color: '#27AE60' }
    };

    const dropdown = document.createElement('div');
    dropdown.id = 'tradeDropdown';
    dropdown.style.cssText = `
        background:white;border-bottom:2px solid #e0d7f5;
        box-shadow:0 4px 12px rgba(131,103,199,0.1);`;

    dropdown.innerHTML = `
        <div style="padding:10px 16px 6px;font-size:11px;color:#aaa;font-weight:700;letter-spacing:0.8px;">
            SELECT A TRADE TO MANAGE
        </div>
        ${activeReserves.map((msg, i) => {
            const d = JSON.parse(msg.message_content || '{}');
            const s = statusMeta[d.status] || { icon: '📋', label: d.status || '—', color: '#888' };
            return `
                <div onclick="selectTrade(${i})"
                     style="padding:11px 16px;cursor:pointer;display:flex;justify-content:space-between;
                            align-items:center;border-top:1px solid #f5f0ff;transition:background 0.15s;"
                     onmouseover="this.style.background='#f5f0ff'"
                     onmouseout="this.style.background=''">
                    <span style="font-weight:700;font-size:13px;color:#333;
                                 overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:200px;">
                        ${d.item_title || 'Unknown Item'}
                    </span>
                    <span style="font-size:12px;color:${s.color};font-weight:700;
                                 white-space:nowrap;margin-left:10px;">
                        ${s.icon} ${s.label}
                    </span>
                </div>`;
        }).join('')}`;

    noticeArea.innerHTML = '';
    noticeArea.appendChild(dropdown);
};

window.selectTrade = function(idx) {
    if (!activeRoomData || !activeReserves[idx]) return;
    const noticeArea = document.getElementById('hubReserveNotice');
    if (!noticeArea) return;
    noticeArea.innerHTML = '';
    noticeArea.appendChild(buildReserveCard(activeReserves[idx], activeRoomData));
};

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
    const targetUserId = context.seller_id;
    return `
        <div style="display:flex;justify-content:space-between;align-items:center;width:100%;">
            <div>
                <a href="user_profile.html?id=${targetUserId}"
                   style="font-weight:700;color:inherit;text-decoration:none;"
                   onmouseover="this.style.textDecoration='underline'"
                   onmouseout="this.style.textDecoration='none'">${context.seller_name || 'User'}</a>
            </div>
            <div style="display:flex; align-items:center; gap: 10px;">
                <div id="chatHeaderTradeBadge"></div>
                <button onclick="openReportModal(${targetUserId})"
                        style="background:#ff4d4f; color:white; border:none; padding:6px 12px; border-radius:8px; cursor:pointer; font-weight:bold; font-size:12px; transition:0.2s;">
                    <i class="fas fa-exclamation-triangle"></i> Report
                </button>
            </div>
        </div>`;
}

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

function buildReserveStatusMessage(data) {
    const textMap = {
        withdrawn:              'Reserve request was withdrawn.',
        declined:               'Reserve request was declined.',
        transaction_cancelled:  `Transaction was cancelled by ${data.cancelled_by_name || 'a party'}.`,
        transaction_completed:  'Transaction completed ✓'
    };
    const text = textMap[data.status] || data.status;

    const div = document.createElement('div');
    div.style.cssText = 'text-align:center;padding:6px 0;margin:6px 0;';
    div.innerHTML = `
        <span style="display:inline-block;background:#f0f0f0;border-radius:20px;
                     padding:7px 16px;font-size:12px;color:#888;">${text}</span>`;
    return div;
}

function buildReserveCard(msg, room) {
    const data    = JSON.parse(msg.message_content || '{}');
    const isISO   = data.item_type === 'wanted' || data.item_type === 'wanted_rent';
    const isSeller = isISO
        ? String(currentUserId) !== String(data.iso_poster_id)
        : String(currentUserId) !== String(data.buyer_id);
    if (data.status === 'transaction_completed') {
        const card = document.createElement('div');
        card.id    = `reserve-card-${msg.message_id}`;
        card.style.cssText = 'background:#f0faf4;border-bottom:2px solid #b7eacb;padding:14px 20px;width:100%;text-align:center;';
        card.innerHTML = `
            <div style="font-size:22px;margin-bottom:6px;">✅</div>
            <div style="font-weight:700;font-size:14px;color:#219150;margin-bottom:4px;">Transaction Complete!</div>
            <div style="font-size:12px;color:#555;margin-bottom:12px;">
                Head to your <strong>transaction history</strong> to leave a review for the other party.
            </div>
            <button type="button" onclick="dismissCompleteCard(${msg.message_id})"
                style="padding:8px 24px;border:none;border-radius:10px;
                       background:var(--primary-purple);color:white;cursor:pointer;font-weight:700;font-size:13px;">
                Got it
            </button>`;
        return card;
    }

    if (data.status === 'rental_started') {
        const card = document.createElement('div');
        card.id    = `reserve-card-${msg.message_id}`;
        card.style.cssText = 'background:#e8f4fd;border-bottom:2px solid #93c5fd;padding:10px 20px;width:100%;';
        card.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:12px;color:#2563eb;font-weight:700;">🔑 Rental in Progress</span>
                <button type="button" onclick="toggleReserveCard(this)"
                        style="background:none;border:none;cursor:pointer;color:#aaa;font-size:16px;">▲</button>
            </div>
            <div class="reserve-card-body">
                <div style="font-weight:700;margin:6px 0;font-size:14px;">
                    <a href="item_detail.html?id=${data.item_id}&type=${data.item_type}"
                       style="color:#333;text-decoration:none;">${data.item_title}</a>
                </div>
                <div style="font-size:12px;color:#555;margin-top:4px;line-height:1.6;">
                    ${isSeller
                        ? `Item is being rented. Click <strong>"Rental Complete"</strong> once the item is returned.`
                        : `Item is being rented. Remember to return it on time.<br>
                           <span style="color:#888;">The seller will confirm once the item is returned.</span>`}
                </div>
                ${isSeller ? `
                <div style="margin-top:10px;">
                    <button type="button" onclick="completeRental(${msg.message_id})"
                        style="width:100%;padding:8px;border:none;border-radius:8px;
                               background:#27AE60;color:white;cursor:pointer;font-weight:700;">
                        Rental Complete ✓
                    </button>
                </div>` : ''}
            </div>`;
        return card;
    }

    const status   = data.status || 'pending';

    const badge = {
        pending:   '<span style="color:#F2994A;font-weight:700;">⏳ Pending</span>',
        declined:  '<span style="color:#828282;font-weight:700;">❌ Declined</span>',
        withdrawn: '<span style="color:#828282;font-weight:700;">↩ Withdrawn</span>'
    }[status] || '';

    let actions = '';
    if (status === 'pending') {
        if (isISO) {
            actions = !isSeller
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
                       ↩ Withdraw Offer
                   </button>`;
        } else {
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
    } else if (status === 'accepted') {
        const isRentType = data.item_type === 'rent' || data.item_type === 'wanted_rent';
        const primaryBtn = isRentType
            ? `<button type="button" onclick="confirmRentalStart(${msg.message_id})"
                   style="flex:1;padding:8px;border:none;border-radius:8px;background:var(--primary-purple);color:white;cursor:pointer;font-weight:700;">
                   Confirm Rental ✓
               </button>`
            : `<button type="button" onclick="completeTransaction(${msg.message_id})"
                   style="flex:1;padding:8px;border:none;border-radius:8px;background:#27AE60;color:white;cursor:pointer;font-weight:700;">
                   Mark as Complete ✓
               </button>`;

        actions = `<div style="display:flex;gap:8px;margin-top:10px;">
            <button type="button" onclick="cancelTransaction(${msg.message_id})"
                style="flex:1;padding:8px;border:1px solid #ccc;border-radius:8px;background:white;cursor:pointer;color:#666;font-weight:700;">
                Cancel Transaction
            </button>
            ${!isSeller ? primaryBtn : ''}
        </div>`;
    }

    const card = document.createElement('div');
    card.id    = `reserve-card-${msg.message_id}`;
    card.style.cssText = 'background:#faf8ff;border-bottom:2px solid #e0d7f5;padding:10px 20px;width:100%;';
    card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;color:#888;">Reserve Request</span>
            <button type="button" onclick="toggleReserveCard(this)"
                    style="background:none;border:none;cursor:pointer;color:#aaa;font-size:16px;">▲</button>
        </div>
        <div class="reserve-card-body">
            <div style="font-weight:700;margin:6px 0;font-size:14px;">
                <a href="item_detail.html?id=${data.item_id}&type=${data.item_type}"
                   style="color:#333;text-decoration:none;">${data.item_title}</a>
            </div>
            <div style="font-size:12px;color:#555;margin-top:4px;">
                ${status === 'accepted'
                    ? (isISO
                        ? (!isSeller
                            ? (data.item_type === 'wanted_rent'
                                ? `Offer accepted! Meet up to receive the item. Click <strong>"Confirm Rental"</strong> once received.`
                                : `Offer accepted! Meet up on campus. Click <strong>"Mark as Complete"</strong> when done.`)
                            : (data.item_type === 'wanted_rent'
                                ? `Offer accepted! Hand over the item on campus. The renter will confirm receipt to start the rental.<br>
                                   <span style="color:#888;">Use "Cancel Transaction" if the deal falls through.</span>`
                                : `Offer accepted! Meet up on campus to complete the transaction.<br>
                                   <span style="color:#888;">The buyer will mark complete when done. Use "Cancel Transaction" if needed.</span>`))
                        : (data.item_type === 'rent'
                            ? (isSeller
                                ? `Reserve accepted! Hand over the item on campus to start the rental.<br>
                                   <span style="color:#888;">The renter will click "Confirm Rental" upon receipt. Use "Cancel Transaction" if the deal falls through.</span>`
                                : `Reserve accepted! Meet up on campus to receive the item. Once received, click <strong>"Confirm Rental"</strong> to begin the rental.`)
                            : (isSeller
                                ? `Reserve accepted! Meet up on campus to complete the transaction.<br>
                                   <span style="color:#888;">The buyer will click "Mark as Complete" once done. Use "Cancel Transaction" if the deal falls through.</span>`
                                : `Reserve accepted! Meet up on campus to complete the transaction. Once done, click <strong>"Mark as Complete"</strong> to confirm.`)))
                    : (isISO
                        ? (isSeller
                            ? `You offered to ${data.item_type === 'wanted_rent' ? 'rent out' : 'sell'} this item.`
                            : `<strong>${data.responder_name}</strong> can ${data.item_type === 'wanted_rent' ? 'rent' : 'sell'} the item you're looking for.`)
                        : (isSeller
                            ? `<strong>${data.buyer_name}</strong> wants to ${data.item_type === 'rent' ? 'rent' : 'reserve'} this item.`
                            : `You sent a ${data.item_type === 'rent' ? 'rent' : 'reserve'} request for this item.`))}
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

window.dismissCompleteCard = function(messageId) {
    const dismissed = JSON.parse(localStorage.getItem('dismissedCompleteCards') || '[]');
    if (!dismissed.includes(String(messageId))) {
        dismissed.push(String(messageId));
        localStorage.setItem('dismissedCompleteCards', JSON.stringify(dismissed));
    }
    activeReserves = activeReserves.filter(m => String(m.message_id) !== String(messageId));
    if (activeRoomData) renderTradeArea(activeReserves, activeRoomData);
};

let reviewTarget = {};
let reviewScore  = 0;

window.openReviewModal = function(transactionId, rateeId, rateeName, itemName, myRole) {
    reviewTarget = { transactionId, rateeId, rateeName, itemName, myRole, ratingId: null };
    reviewScore  = 0;
    document.getElementById('reviewModalSubtitle').textContent =
        `${itemName} · reviewing ${rateeName} as ${myRole}`;
    document.querySelectorAll('.review-star').forEach(s => s.style.color = '#ddd');
    document.getElementById('reviewComment').value = '';
    document.getElementById('reviewModal').style.display = 'flex';
};

window.openEditReviewModal = function(ratingId, score, comment, rateeId, rateeName, itemName, myRole) {
    reviewTarget = { ratingId, rateeId, rateeName, itemName, myRole, transactionId: null };
    reviewScore  = Number(score);
    document.getElementById('reviewModalSubtitle').textContent =
        `${itemName} · reviewing ${rateeName} as ${myRole}`;
    document.querySelectorAll('.review-star').forEach(s => {
        s.style.color = Number(s.dataset.val) <= reviewScore ? '#FF9800' : '#ddd';
    });
    document.getElementById('reviewComment').value = comment || '';
    document.getElementById('reviewModal').style.display = 'flex';
};

window.closeReviewModal = function() {
    document.getElementById('reviewModal').style.display = 'none';
};

window.setReviewStar = function(val) {
    reviewScore = val;
    document.querySelectorAll('.review-star').forEach(s => {
        s.style.color = Number(s.dataset.val) <= val ? '#FF9800' : '#ddd';
    });
};

window.submitReview = async function() {
    if (!reviewScore) { alert('Please select a star rating.'); return; }
    const comment = document.getElementById('reviewComment').value.trim();
    const token   = localStorage.getItem('jwtToken');
    try {
        const isEdit = !!reviewTarget.ratingId;
        const url    = isEdit
            ? `${BASE_USER_URL}/rating/${reviewTarget.ratingId}`
            : `${BASE_USER_URL}/rating`;
        const body   = isEdit
            ? { score: reviewScore, comment, rater_id: currentUserId }
            : { transaction_id: reviewTarget.transactionId, rater_id: currentUserId, ratee_id: reviewTarget.rateeId, score: reviewScore, comment };

        const res  = await fetch(url, {
            method:  isEdit ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body:    JSON.stringify(body)
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error || 'Failed');
        closeReviewModal();
        await loadHistoryAndRatings();
    } catch (err) { alert('Failed to submit review: ' + err.message); }
};

window.respondReserve = async function(messageId, action) {
    const confirmMessages = {
        withdraw: 'Are you sure you want to withdraw this reserve request?',
        decline:  'Are you sure you want to decline this reserve request?'
    };
    if (confirmMessages[action]) {
        showConfirmModal(confirmMessages[action], () => doRespondReserve(messageId, action));
    } else {
        await doRespondReserve(messageId, action);
    }
};

async function doRespondReserve(messageId, action) {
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

window.cancelTransaction = async function(messageId) {
    showConfirmModal('Are you sure you want to cancel this transaction?', async () => {
        const token = localStorage.getItem('jwtToken');
        try {
            const res  = await fetch(`${BASE_URL}/chatroom/transaction/cancel`, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
                body:    JSON.stringify({
                    message_id:        messageId,
                    cancelled_by_id:   currentUserId,
                    cancelled_by_name: currentUser.nickname || 'User'
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            await reloadCurrentChat();
        } catch (err) { alert('Action failed: ' + err.message); }
    });
};

window.completeTransaction = async function(messageId) {
    showConfirmModal('Confirm that the transaction is complete? This cannot be undone.', async () => {
        const token = localStorage.getItem('jwtToken');
        try {
            const res  = await fetch(`${BASE_URL}/chatroom/transaction/complete`, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
                body:    JSON.stringify({ message_id: messageId, buyer_id: currentUserId })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            await reloadCurrentChat();
        } catch (err) { alert('Action failed: ' + err.message); }
    });
};

window.confirmRentalStart = async function(messageId) {
    showConfirmModal('Confirm that you have received the item and the rental has started?', async () => {
        const token = localStorage.getItem('jwtToken');
        try {
            const res  = await fetch(`${BASE_URL}/chatroom/rental/confirm`, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
                body:    JSON.stringify({ message_id: messageId, buyer_id: currentUserId })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            await reloadCurrentChat();
        } catch (err) { alert('Action failed: ' + err.message); }
    });
};

window.completeRental = async function(messageId) {
    showConfirmModal('Confirm that the item has been returned and the rental is complete?', async () => {
        const token = localStorage.getItem('jwtToken');
        try {
            const res  = await fetch(`${BASE_URL}/chatroom/rental/complete`, {
                method:  'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
                body:    JSON.stringify({ message_id: messageId, seller_id: currentUserId })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            await reloadCurrentChat();
        } catch (err) { alert('Action failed: ' + err.message); }
    });
};


// ═══════════════════════════════════════════════════════════
//  Report — 檢舉功能 (含多圖壓縮)  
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
        const res = await fetch(`${BASE_USER_URL}/${currentUserId}/violations`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        const data = await res.json();

        if (data.success) {
            const violations = data.data;

            if (violations.length === 0) {
                list.innerHTML = `
                    <div style="text-align:center; padding:40px; background:#f0edfa; border-radius:15px; margin-top:10px;">
                        <div style="font-size:40px; margin-bottom:10px;">✨</div>
                        <div style="font-size:18px; font-weight:900; color:var(--primary-purple);">Perfect Record!</div>
                        <div style="color:#666; margin-top:5px; font-size:14px;">You follow all community guidelines and have an excellent credit history.</div>
                    </div>`;
                return;
            }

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