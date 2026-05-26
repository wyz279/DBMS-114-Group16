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
                fetchAndRenderSections({ search: this.value.trim() });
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

async function fetchAndRenderSections(params = {}) {
    ['newArrivalsGrid', 'campusSurvivalGrid', 'cozyDormGrid'].forEach(id => {
        const g = document.getElementById(id);
        if (g) g.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading items...</p>';
    });

    try {
        const response = await ItemAPI.getDisplayItems(params);
        const items = response.data || [];

        // New Arrivals: newest 9
        renderGrid('newArrivalsGrid', items.slice(0, 9));

        // Campus Survival: category_id in [11, 22~26, 28]
        const campusItems = items
            .filter(item => CAMPUS_SURVIVAL_IDS.has(Number(item.category_id)))
            .slice(0, 9);
        renderGrid('campusSurvivalGrid', campusItems);

        // Cozy Dorm: category_id in [29~33, 35]
        const dormItems = items
            .filter(item => COZY_DORM_IDS.has(Number(item.category_id)))
            .slice(0, 9);
        renderGrid('cozyDormGrid', dormItems);

    } catch (error) {
        console.error("渲染首頁商品失敗:", error);
        ['newArrivalsGrid', 'campusSurvivalGrid', 'cozyDormGrid'].forEach(id => {
            const g = document.getElementById(id);
            if (g) g.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load items. Please check if backend server is running.</p>';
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
        authArea.innerHTML = `
            <div class="header-user-actions" style="display:flex; align-items:center; gap:15px;">
                <div class="msg-icon" onclick="location.href='profile.html#chatroom'" style="cursor:pointer; color:var(--primary-purple); font-size:20px;">
                    <i class="fas fa-comment-dots"></i>
                </div>
                <a href="profile.html" style="text-decoration:none;">
                    <div class="user-avatar" style="width:35px; height:35px; border-radius:50%; overflow:hidden; border:2px solid var(--primary-purple);">
                        <img src="${user.avatar || 'https://via.placeholder.com/35'}" style="width:100%; height:100%; object-fit:cover;">
                    </div>
                </a>
                <a href="sell.html" class="btn-sell">Sell & Share</a>
                <button onclick="logoutUser()" style="background:none; border:none; color:#999; cursor:pointer; font-size:12px;">Logout</button>
            </div>
        `;
    }
}

window.logoutUser = function() {
    localStorage.removeItem('currentUser');
    window.location.reload();
};

// 打開右下角聊天視窗
window.openMiniChat = function(name) {
    document.getElementById('chatTargetName').innerText = name;
    document.getElementById('miniChat').style.display = 'flex';
}
// 關閉右下角聊天視窗
window.closeMiniChat = function() {
    document.getElementById('miniChat').style.display = 'none';
}
