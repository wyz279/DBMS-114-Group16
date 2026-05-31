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
        const userId = user.user_id || user.id || user._id; // 強化 ID 抓取防呆

        // 🌟 關鍵新增：檢查身分！如果是管理員，就在右上角插入專屬按鈕
        if (user.role === 'admin' || user.role === 'Admin') {
            const adminBtn = document.createElement('a');
            adminBtn.href = "admin.html";
            adminBtn.innerHTML = `<i class="fas fa-hammer"></i> Admin Panel`;
            adminBtn.style.cssText = "background:#e74c3c; color:white; padding:8px 15px; border-radius:8px; text-decoration:none; font-weight:bold; margin-right:15px; display:inline-flex; align-items:center; gap:5px;";
            
            // 把按鈕塞在 authArea 的最前面
            authArea.insertBefore(adminBtn, authArea.firstChild);
        }

        // 登入後立刻去後端抓通知
        if (userId) {
            fetchNotifications(userId);
        }
    }
}

/* =========================================
   聊天室相關功能 (Chat UI)
   ========================================= */

// 開啟右下角小聊天窗
window.openMiniChat = function(name) {
    const chatBox = document.getElementById('miniChat');
    const targetName = document.getElementById('chatTargetName');
    if (chatBox && targetName) {
        targetName.innerText = `Chat with ${name}`;
        chatBox.style.display = 'flex';
    }
    
    // 關閉下拉選單
    const msgDropdown = document.getElementById('msgDropdown');
    if (msgDropdown) msgDropdown.classList.remove('show');
};

// 關閉右下角小聊天窗
window.closeMiniChat = function() {
    const chatBox = document.getElementById('miniChat');
    if (chatBox) chatBox.style.display = 'none';
};

// 點擊訊息：關閉下拉選單 + 打開小聊天框
window.openDirectChat = function(name, lastMsg) {
    const msgDropdown = document.getElementById('msgDropdown');
    if (msgDropdown) msgDropdown.classList.remove('show');
    openMiniChat(name);
};

// 簡單的傳送訊息功能 (前端模擬)
window.sendMessage = function() {
    const input = document.getElementById('chatInput');
    const body = document.getElementById('chatBody');
    
    if (input && body && input.value.trim() !== "") {
        const newMsg = document.createElement('div');
        newMsg.className = 'msg-sent';
        newMsg.innerText = input.value;
        body.appendChild(newMsg);
        
        input.value = "";
        body.scrollTop = body.scrollHeight; // 滾動到底部
    }
};

/* =========================================
   通知系統 (Notifications)
   ========================================= */

// 展開 / 收起通知下拉選單
window.toggleNotifMenu = function() {
    const menu = document.getElementById('notif-menu');
    if (menu) menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
};

// 切換訊息下拉選單
window.toggleMsgDropdown = function(event) {
    event.stopPropagation();
    const dropdown = document.getElementById('msgDropdown');
    if (dropdown) dropdown.classList.toggle('show');
};

// 點擊頁面其他地方關閉下拉選單
window.onclick = function(event) {
    const msgDropdown = document.getElementById('msgDropdown');
    if (msgDropdown && !event.target.closest('.msg-dropdown-container')) {
        msgDropdown.classList.remove('show');
    }
};

// 去後端抓通知清單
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

// 把通知畫到畫面上 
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

    list.innerHTML = notifs.map(n => `
        <div style="padding:12px; border-bottom:1px solid #f5f5f7; background:${n.is_read ? 'white' : '#f0edfa'}; cursor:pointer; border-radius:8px; transition:0.3s;" 
             onclick="markAsRead(${n.notification_id})"
             onmouseover="this.style.filter='brightness(0.95)'"
             onmouseout="this.style.filter='brightness(1)'">
            <div style="font-weight:900; font-size:13px; color:var(--deep-purple);">${n.title}</div>
            <div style="font-size:12px; color:#555; margin-top:4px; line-height:1.4;">${n.content}</div>
        </div>
    `).join('');
};

// 點擊單筆通知變成已讀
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

// 一鍵全部已讀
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
        window.location.href = "auth.html"; // 確保導向正確的登入頁面
    }
};