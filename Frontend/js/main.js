import { ItemAPI } from './api.js';
import { getItemLabel, buildProductCard } from './items-display.js';

const CAMPUS_SURVIVAL_IDS = new Set([11, 22, 23, 24, 25, 26, 28]);
const COZY_DORM_IDS = new Set([29, 30, 31, 32, 33, 35]);

document.addEventListener('DOMContentLoaded', function() {
    checkAuthAndRenderHeader();

    const heroShareBtn = document.getElementById('heroShareBtn') || document.querySelector('.btn-share');
    if (heroShareBtn) {
        const user = JSON.parse(localStorage.getItem('currentUser'));
        heroShareBtn.href = user ? 'sell.html' : 'auth.html';
    }

    fetchAndRenderSections();
    fetchAndRenderISOSidebar();

    const searchInput = document.getElementById('homeSearchInput');
    if (searchInput) {
        searchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                const val = this.value.trim();
                fetchAndRenderSections(val ? { search: val } : {});
            }
        });
        searchInput.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                this.value = '';
                fetchAndRenderSections({});
            }
        });
    }
});

function renderGrid(gridId, items) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    if (items.length === 0) {
        grid.innerHTML = '<p style="color:#888; grid-column:1/-1; padding:20px 0;">No items found.</p>';
        return;
    }
    grid.innerHTML = items.map(item => buildProductCard(item)).join('');
}

const NORMAL_SECTIONS = ['newArrivalsSection', 'campusSurvivalSection', 'cozyDormSection'];

async function fetchAndRenderSections(params = {}) {
    const isSearching = !!(params.search && params.search.trim());

    NORMAL_SECTIONS.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = isSearching ? 'none' : 'block';
    });
    const searchSection = document.getElementById('searchResultsSection');
    if (searchSection) searchSection.style.display = isSearching ? 'block' : 'none';

    const loadingIds = isSearching
        ? ['searchResultsGrid']
        : ['newArrivalsGrid', 'campusSurvivalGrid', 'cozyDormGrid'];
    loadingIds.forEach(id => {
        const g = document.getElementById(id);
        if (g) g.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading items...</p>';
    });

    try {
        const response = await ItemAPI.getDisplayItems(params);
        const allItems = (response.data || []).filter(
            item => item.item_type !== 'wanted' && item.item_type !== 'wanted_rent'
        );

        if (isSearching) {
            const title = document.getElementById('searchResultsTitle');
            if (title) title.textContent = `Search Results for "${params.search}"`;
            renderGrid('searchResultsGrid', allItems);
            return;
        }

        const newArrivalItems = allItems.slice(0, 9);
        const shownIds = new Set(newArrivalItems.map(item => `${item.item_id}_${item.item_type}`));
        renderGrid('newArrivalsGrid', newArrivalItems);

        const campusItems = allItems
            .filter(item => !shownIds.has(`${item.item_id}_${item.item_type}`) && CAMPUS_SURVIVAL_IDS.has(Number(item.category_id)))
            .slice(0, 9);
        renderGrid('campusSurvivalGrid', campusItems);

        const dormItems = allItems
            .filter(item => !shownIds.has(`${item.item_id}_${item.item_type}`) && COZY_DORM_IDS.has(Number(item.category_id)))
            .slice(0, 9);
        renderGrid('cozyDormGrid', dormItems);

    } catch (error) {
        console.error("渲染首頁商品失敗:", error);
        loadingIds.forEach(id => {
            const g = document.getElementById(id);
            if (g) g.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load. Please check if backend is running.</p>';
        });
    }
}

async function fetchAndRenderISOSidebar() {
    const sidebar = document.getElementById('isoSidebarList');
    if (!sidebar) return;

    try {
        const [wantedRes, wantedRentRes] = await Promise.all([
            ItemAPI.getDisplayItems({ item_type: 'wanted' }),
            ItemAPI.getDisplayItems({ item_type: 'wanted_rent' })
        ]);

        const items = [
            ...(wantedRes.data || []),
            ...(wantedRentRes.data || [])
        ]
        .sort((a, b) => new Date(b.create_date) - new Date(a.create_date))
        .slice(0, 5);

        sidebar.innerHTML = '';

        if (items.length === 0) {
            sidebar.innerHTML = '<p style="color:#888; font-size:13px;">No requests yet.</p>';
            return;
        }

        items.forEach(item => {
            const { label } = getItemLabel(item);
            const isRentRequest = item.item_type === 'wanted_rent';
            const labelColor = isRentRequest ? '#f78596' : '#8367C7';
            const cardClass = isRentRequest ? 'iso-card rent-request' : 'iso-card';
            const budgetText = isRentRequest
                ? `Budget: $${item.p1} - $${item.p2} / day`
                : `Budget: $${item.p1} - $${item.p2}`;

            sidebar.innerHTML += `
                <a href="item_detail.html?id=${item.item_id}&type=${item.item_type}" class="${cardClass}" style="text-decoration:none; display:block;">
                    <span style="font-size:11px; color:${labelColor}; font-weight:900;">${label}</span>
                    <p style="font-weight:700; margin:5px 0; color:#000;">${item.title}</p>
                    <p style="font-size:12px; color:#E91E63; font-weight:700;">${budgetText}</p>
                </a>
            `;
        });

    } catch (error) {
        console.error("渲染 ISO 側邊欄失敗:", error);
    }
}

function checkAuthAndRenderHeader() {
    const authArea = document.getElementById('header-auth-area') || document.querySelector('.header-actions');
    if (!authArea) return;

    const user = JSON.parse(localStorage.getItem('currentUser'));

    if (user) {
        const userId = user.user_id || user.id || user._id; 
        
        authArea.innerHTML = `
            <div class="header-user-actions" style="display:flex; align-items:center; gap:15px; position:relative;">
                
                <!-- 🔔 新增的小鈴鐺與紅點點 -->
                <div class="notif-icon" onclick="toggleNotifMenu()" style="cursor:pointer; color:var(--primary-purple); font-size:20px; position:relative;">
                    <i class="fas fa-bell"></i>
                    <span id="notif-badge" style="display:none; position:absolute; top:-5px; right:-8px; background:#E91E63; color:white; font-size:10px; font-weight:900; padding:2px 6px; border-radius:10px;">0</span>
                </div>

                <!-- 📜 隱藏的通知下拉選單 -->
                <div id="notif-menu" style="display:none; position:absolute; top:45px; right:120px; width:300px; background:white; border-radius:15px; box-shadow:0 5px 20px rgba(0,0,0,0.15); border:1px solid #E0E0E0; z-index:9999; overflow:hidden;">
                    <div style="padding:12px 15px; border-bottom:1px solid #eee; display:flex; justify-content:space-between; align-items:center; background:var(--light-gray);">
                        <span style="font-weight:900; font-size:14px; color:var(--deep-purple);">Notifications</span>
                        <span onclick="markAllAsRead()" style="font-size:12px; color:var(--primary-purple); cursor:pointer; font-weight:700;">Mark all read</span>
                    </div>
                    <div id="notif-list" style="max-height:300px; overflow-y:auto; padding:5px;">
                        <div style="text-align:center; color:#888; font-size:12px; padding:20px;">Loading...</div>
                    </div>
                </div>

                <!-- 💬 聊天室下拉選單容器 -->
                <div class="msg-icon-container" style="position:relative; margin-left:5px; margin-right:10px;">
                    <div class="msg-icon" onclick="toggleChatMenu()" style="cursor:pointer; color:var(--primary-purple); font-size:20px; position:relative;">
                        <i class="fas fa-comment-dots"></i>
                        <span id="msg-badge" style="display:none; position:absolute; top:-5px; right:-8px; background:#E91E63; color:white; font-size:10px; font-weight:900; padding:2px 6px; border-radius:10px;">0</span>
                    </div>
                    <!-- 📜 隱藏的聊天下拉選單 -->
                    <div id="chat-menu" style="display:none; position:absolute; top:45px; right:-50px; width:280px; background:white; border-radius:15px; box-shadow:0 5px 20px rgba(0,0,0,0.15); border:1px solid #E0E0E0; z-index:9999; overflow:hidden;">
                        <div style="padding:12px 15px; border-bottom:1px solid #eee; background:var(--light-gray);">
                            <span style="font-weight:900; font-size:14px; color:var(--deep-purple);">Recent Messages</span>
                        </div>
                        <div id="chat-preview-list" style="max-height:300px; overflow-y:auto; padding:5px;">
                            <div style="text-align:center; color:#888; font-size:12px; padding:20px;">Loading...</div>
                        </div>
                        <div style="padding:10px; text-align:center; border-top:1px solid #eee; background:#fafafa;">
                            <a href="profile.html#chat" onclick="if(window.location.pathname.includes('profile.html')) { window.switchTab(null, 'chat'); }" style="color:var(--primary-purple); font-size:13px; font-weight:900; text-decoration:none; display:block;">View all in Chat Hub</a>
                        </div>
                    </div>
                </div>

                <a href="profile.html" style="text-decoration:none;">
                    <div class="user-avatar" style="width:35px; height:35px; border-radius:50%; overflow:hidden; border:2px solid var(--primary-purple);">
                        <img src="${user.avatar_url || user.avatar || 'https://via.placeholder.com/35'}" style="width:100%; height:100%; object-fit:cover;">
                    </div>
                </a>
                <a href="sell.html" class="btn-sell">Sell & Share</a>
                <button onclick="logoutUser()" style="background:none; border:none; color:#999; cursor:pointer; font-size:12px;">Logout</button>
            </div>
        `;

        // 🌟 關鍵新增：檢查身分！如果是管理員，就在右上角插入專屬按鈕
        if (user.role === 'admin' || user.role === 'Admin') {
            const adminBtn = document.createElement('a');
            adminBtn.href = "admin.html";
            adminBtn.innerHTML = `<i class="fas fa-hammer"></i> Admin Panel`;
            adminBtn.style.cssText = "background:#e74c3c; color:white; padding:8px 15px; border-radius:8px; text-decoration:none; font-weight:bold; margin-right:15px; display:inline-flex; align-items:center; gap:5px;";
            
            // 把按鈕塞在 authArea 的最前面
            authArea.insertBefore(adminBtn, authArea.firstChild);
        }

        // 登入後立刻去後端抓通知和未讀訊息
        if (userId) {
            fetchNotifications(userId);
            fetchUnreadMessageCount(userId);
        }
    } else {
        authArea.innerHTML = `
            <div class="auth-buttons" style="display: flex; gap: 15px; align-items: center;">
                <a href="auth.html" class="auth-links" style="color:var(--deep-purple); text-decoration:none; font-weight:600;">Sign up | Log in</a>
                <a href="auth.html" class="btn-sell">Sell & Share</a> 
            </div>
        `;
    }
}

/* =========================================
   通知與聊天預覽系統 (Dropdowns)
   ========================================= */

// 展開 / 收起聊天下拉選單
window.toggleChatMenu = function() {
    const menu = document.getElementById('chat-menu');
    const notifMenu = document.getElementById('notif-menu');
    if (notifMenu) notifMenu.style.display = 'none'; 
    
    if (menu) {
        menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
        if (menu.style.display === 'block') {
            const user = JSON.parse(localStorage.getItem('currentUser'));
            if (user) fetchChatPreviews(user.user_id || user.id || user._id);
        }
    }
};

// 展開 / 收起通知下拉選單
window.toggleNotifMenu = function() {
    const menu = document.getElementById('notif-menu');
    const chatMenu = document.getElementById('chat-menu');
    if (chatMenu) chatMenu.style.display = 'none'; 
    
    if (menu) menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
};

// 點擊頁面其他地方關閉所有下拉選單
window.onclick = function(event) {
    const notifMenu = document.getElementById('notif-menu');
    const chatMenu = document.getElementById('chat-menu');
    
    if (notifMenu && !event.target.closest('.notif-icon') && !event.target.closest('#notif-menu')) {
        notifMenu.style.display = 'none';
    }
    if (chatMenu && !event.target.closest('.msg-icon-container') && !event.target.closest('#chat-menu')) {
        chatMenu.style.display = 'none';
    }
};

// -----------------------------------------
// 聊天室預覽資料撈取與渲染
// -----------------------------------------
window.fetchChatPreviews = async function(userId) {
    try {
        const token = localStorage.getItem('jwtToken');
        const [roomsRes, unreadRes] = await Promise.all([
            fetch(`http://127.0.0.1:3000/chatroom/list/${userId}`, {
                headers: { 'Authorization': `jwt ${token}` }
            }),
            fetch(`http://127.0.0.1:3000/message/unread/${userId}`, {
                headers: { 'Authorization': `jwt ${token}` }
            })
        ]);
        const roomsData = await roomsRes.json();
        const rooms = Array.isArray(roomsData) ? roomsData : (roomsData.data || []);

        const unreadMap = {};
        if (unreadRes.ok) {
            const unreadData = await unreadRes.json();
            const unreadList = Array.isArray(unreadData) ? unreadData : (unreadData.data || []);
            unreadList.forEach(r => { unreadMap[r.chatroom_id] = r.unread_count || 0; });
        }

        renderChatPreviews(rooms, userId, unreadMap);
    } catch(e) { console.error("Failed to fetch chat previews:", e); }
};

window.renderChatPreviews = function(rooms, currentUserId, unreadMap = {}) {
    const list = document.getElementById('chat-preview-list');
    if (!list) return;

    if (rooms.length === 0) {
        list.innerHTML = '<div style="text-align:center; color:#999; font-size:12px; padding:20px; font-weight:700;">No messages yet!</div>';
        return;
    }

    const recentRooms = rooms.slice(0, 5);

    list.innerHTML = recentRooms.map(room => {
        const isSeller = room.seller_id == currentUserId;
        const nick   = isSeller ? (room.buyer_nickname  || `User #${room.buyer_id}`)  : (room.seller_nickname || `User #${room.seller_id}`);
        const avatar = isSeller ? room.buyer_avatar : room.seller_avatar;
        const hasUnread = (unreadMap[room.chatroom_id] || 0) > 0;

        const avatarHtml = avatar
            ? `<img src="${avatar}" alt="${nick}"
                    style="width:35px;height:35px;border-radius:50%;object-fit:cover;flex-shrink:0;"
                    onerror="this.onerror=null;this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div style="display:none;width:35px;height:35px;border-radius:50%;background:#8367C7;color:white;
                           align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;">
                   ${nick.charAt(0).toUpperCase()}
               </div>`
            : `<div style="width:35px;height:35px;border-radius:50%;background:#8367C7;color:white;
                           display:flex;align-items:center;justify-content:center;font-weight:bold;flex-shrink:0;">
                   ${nick.charAt(0).toUpperCase()}
               </div>`;

        const unreadDot = hasUnread
            ? `<div style="width:9px;height:9px;border-radius:50%;background:#E91E63;flex-shrink:0;"></div>`
            : '';

        return `
            <div style="padding:12px; border-bottom:1px solid #f5f5f7; cursor:pointer; border-radius:8px; transition:0.3s; display:flex; align-items:center; gap:12px;"
                 onclick="window.location.href='profile.html#chat';"
                 onmouseover="this.style.backgroundColor='#f0edfa'"
                 onmouseout="this.style.backgroundColor='transparent'">
                <div style="position:relative;flex-shrink:0;display:flex;">
                    ${avatarHtml}
                </div>
                <div style="overflow:hidden; flex-grow:1; text-align:left;">
                    <div style="font-weight:900; font-size:13px; color:var(--deep-purple); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${nick}</div>
                    <div style="font-size:12px; color:#888; margin-top:4px;">Click to view conversation</div>
                </div>
                ${unreadDot}
            </div>
        `;
    }).join('');
};

window.fetchUnreadMessageCount = async function(userId) {
    try {
        const token = localStorage.getItem('jwtToken');
        const res = await fetch(`http://127.0.0.1:3000/message/unread/${userId}`, {
            headers: { 'Authorization': `jwt ${token}` }
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.data || []);
        const total = list.filter(r => (r.unread_count || 0) > 0).length;
        const badge = document.getElementById('msg-badge');
        if (badge) {
            if (total > 0) {
                badge.innerText = total > 99 ? '99+' : total;
                badge.style.display = 'block';
            } else {
                badge.style.display = 'none';
            }
        }
    } catch(e) { console.error("Failed to fetch unread message count:", e); }
};

// -----------------------------------------
// 通知資料撈取與渲染
// -----------------------------------------
window.fetchNotifications = async function(userId) {
    try {
        const token = localStorage.getItem('jwtToken'); 
        const res = await fetch(`http://127.0.0.1:3000/api/notifications/${userId}`, {
            headers: { 'Authorization': `jwt ${token}` } 
        });
        const data = await res.json();
        if (data.success) renderNotifications(data.data);
    } catch(e) { console.error("Failed to fetch notifications:", e); }
};

window.renderNotifications = function(notifs) {
    const list = document.getElementById('notif-list');
    const badge = document.getElementById('notif-badge');
    
    if (!list || !badge) return;
    
    const unreadCount = notifs.filter(n => !n.is_read).length;
    if (unreadCount > 0) {
        badge.innerText = unreadCount > 99 ? '99+' : unreadCount;
        badge.style.display = 'block';
    } else {
        badge.style.display = 'none';
    }

    if (notifs.length === 0) {
        list.innerHTML = '<div style="text-align:center; color:#999; font-size:12px; padding:20px; font-weight:700;">No notifications yet!</div>';
        return;
    }

    const dismissed = JSON.parse(localStorage.getItem('dismissedNotifs') || '[]');
    const visible = notifs.filter(n => !dismissed.includes(n.notification_id));

    if (visible.length === 0) {
        list.innerHTML = '<div style="text-align:center; color:#999; font-size:12px; padding:20px; font-weight:700;">No notifications yet!</div>';
        return;
    }

    list.innerHTML = visible.map(n => `
        <div style="padding:12px; border-bottom:1px solid #f5f5f7; background:${n.is_read ? 'white' : '#f0edfa'}; border-radius:8px; transition:0.3s; text-align:left; position:relative;"
             onmouseover="this.style.filter='brightness(0.95)'"
             onmouseout="this.style.filter='brightness(1)'">
            <div onclick="handleNotifClick(${n.notification_id}, '${n.source_type || ''}', ${n.source_id || 0})" style="cursor:pointer; padding-right:20px;">
                <div style="font-weight:900; font-size:13px; color:var(--deep-purple);">${n.title}</div>
                <div style="font-size:12px; color:#555; margin-top:4px; line-height:1.4;">${n.content}</div>
            </div>
            <span onclick="dismissNotif(${n.notification_id})"
                  style="position:absolute; top:8px; right:10px; font-size:14px; color:#bbb; cursor:pointer; font-weight:700; line-height:1;"
                  onmouseover="this.style.color='#888'" onmouseout="this.style.color='#bbb'">✕</span>
        </div>
    `).join('');
};

window.markAsRead = async function(notifId) {
    try {
        const token = localStorage.getItem('jwtToken');
        await fetch(`http://127.0.0.1:3000/api/notifications/${notifId}/read`, { 
            method: 'PUT',
            headers: { 'Authorization': `jwt ${token}` }
        });
        const user = JSON.parse(localStorage.getItem('currentUser'));
        if(user) fetchNotifications(user.user_id || user.id || user._id);
    } catch(e) { console.error(e); }
};

// 通知點擊：只有 chatroom 類型才跳轉，其餘只已讀
window.handleNotifClick = async function(notifId, sourceType, sourceId) {
    markAsRead(notifId);

    const isChatroom = sourceType === 'chatroom' && sourceId;
    const isRating   = sourceType === 'Rating';

    if (isRating) {
        if (window.location.pathname.includes('profile.html')) {
            window.switchTab(null, 'reviews');
        } else {
            window.location.href = 'profile.html#reviews';
        }
        return;
    }

    if (!isChatroom) return; // report 等通知只已讀，不跳轉

    if (window.location.pathname.includes('profile.html')) {
        if (typeof window.jumpToChatroom === 'function') {
            await window.jumpToChatroom(sourceId);
        } else {
            window.switchTab(null, 'chat');
        }
    } else {
        sessionStorage.setItem('openChatroomId', String(sourceId));
        window.location.href = 'profile.html#chat';
    }
};

window.dismissNotif = function(notifId) {
    const dismissed = JSON.parse(localStorage.getItem('dismissedNotifs') || '[]');
    if (!dismissed.includes(notifId)) dismissed.push(notifId);
    localStorage.setItem('dismissedNotifs', JSON.stringify(dismissed));
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (user) fetchNotifications(user.user_id || user.id || user._id);
};

window.markAllAsRead = async function() {
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if(!user) return;
    const userId = user.user_id || user.id || user._id;
    try {
        const token = localStorage.getItem('jwtToken');
        await fetch(`http://127.0.0.1:3000/api/notifications/user/${userId}/read-all`, { 
            method: 'PUT',
            headers: { 'Authorization': `jwt ${token}` }
        });
        fetchNotifications(userId); 
    } catch(e) { console.error(e); }
};

/* =========================================
   登出功能 (Logout)
   ========================================= */
window.logoutUser = function(event) {
    if (event) event.preventDefault();
    if (confirm("Are you sure you want to log out?")) {
        localStorage.removeItem('currentUser');
        localStorage.removeItem('jwtToken');
        window.location.href = "auth.html"; 
    }
};