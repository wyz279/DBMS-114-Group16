/* ========================================
   全站 JavaScript - 首頁動態陳列與搜尋整合版
   ======================================== */
import { ItemAPI } from './api.js';

document.addEventListener('DOMContentLoaded', function() {
    
    // 1. 初始化檢查登入狀態並渲染 Header
    checkAuthAndRenderHeader();

    // 2. 處理 Hero Section 的 「Share Now」 按鈕跳轉邏輯
    const heroShareBtn = document.getElementById('heroShareBtn') || document.querySelector('.btn-share');
    if (heroShareBtn) {
        const user = JSON.parse(localStorage.getItem('currentUser'));
        heroShareBtn.href = user ? 'sell.html' : 'auth.html';
    }

    // 3. 核心功能：首頁首波商品載入
    fetchAndRenderDisplayItems();

    // 4. 核心功能：監聽關鍵字搜尋框 (按下 Enter 時觸發)
    const searchInput = document.getElementById('homeSearchInput');
    if (searchInput) {
        searchInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                const keyword = this.value.trim();
                console.log("正在搜尋關鍵字:", keyword);
                // 帶入 search 參數重新呼叫 API
                fetchAndRenderDisplayItems({ search: keyword });
            }
        });
    }

    // 5. 獲取所有需要的元素 (篩選標籤相關，供未來分類按鈕聯動)
    const priceBtn = document.getElementById('priceSort');
    const allChips = document.querySelectorAll('.chip');
    const normalChips = document.querySelectorAll('.chip:not(.price-sort)');

    if (priceBtn) {
        priceBtn.addEventListener('click', function() {
            const icon = this.querySelector('i');
            let currentOrder = this.getAttribute('data-order');
            allChips.forEach(c => c.classList.remove('active'));
            this.classList.add('active');

            if (currentOrder === 'none' || currentOrder === 'desc') {
                this.setAttribute('data-order', 'asc');
                if (icon) icon.className = 'fas fa-caret-down sort-icon';
                fetchAndRenderDisplayItems({ sort: 'price_low' }); // 聯動後端排序
            } else {
                this.setAttribute('data-order', 'desc');
                if (icon) icon.className = 'fas fa-caret-up sort-icon';
                fetchAndRenderDisplayItems({ sort: 'price_high' }); // 聯動後端排序
            }
        });
    }
});

/* ========================================
   核心功能：向後端請求商品並渲染至網格
   ======================================== */
async function fetchAndRenderDisplayItems(params = {}) {
    const grid = document.getElementById('homepageProductGrid');
    if (!grid) return;

    grid.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading items...</p>';

    try {
        // 呼叫 api.js 裡封裝好的 getDisplayItems
        const response = await ItemAPI.getDisplayItems(params);
        console.log("首頁商品 API 回傳結果:", response);

        // 根據後端 itemController.js，資料放在 response.data 中
        const items = response.data || []; 
        grid.innerHTML = ''; // 清空載入中字樣

        if (items.length === 0) {
            grid.innerHTML = '<p style="color:#888; grid-column:1/-1; padding: 20px 0;">No items found matching your criteria.</p>';
            return;
        }

        items.forEach(item => {
            // 處理圖片路徑：後端傳回的是純檔名陣列，要加上後端主機的 uploads/ 路徑
            const imageUrl = (item.images && item.images.length > 0)
                ? `http://localhost:3000/uploads/${item.images[0]}`
                : 'https://via.placeholder.com/300x300?text=CampuShare';

            // 處理價格顯示標籤 (p1 欄位對應各子資料表的主價格)
            let priceText = `$${item.p1}`;
            if (item.item_type === 'rent') {
                priceText = `$${item.p1} / day`;
            } else if (item.item_type === 'wanted_rent') {
                priceText = `$${item.p1} - $${item.p2} / day`;
            } else if (item.item_type === 'wanted') {
                priceText = `$${item.p1} - $${item.p2}`;
            }

            // 動態產生你在 index.html 定義好的 A 標籤商品卡片結構
            const cardHtml = `
                <a href="item_detail.html?id=${item.item_id}&type=${item.item_type}" class="product-card" style="text-decoration:none; color:inherit;">
                    <div class="product-image" style="background-image: url('${imageUrl}'); background-size: cover; background-position: center; position:relative; height:180px; border-radius:10px; background-color:#f5f5f7;">
                        <span class="type-tag ${item.item_type.toLowerCase()}" style="position:absolute; top:10px; left:10px; background:var(--primary-purple); color:white; padding:3px 8px; border-radius:4px; font-size:10px; font-weight:900;">
                            ${item.item_type.toUpperCase()}
                        </span>
                    </div>
                    <div class="product-name" style="font-weight:700; margin-top:10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                        ${item.title}
                    </div>
                    <div class="product-price" style="color:var(--primary-purple); font-weight:900; margin-top:4px;">
                        ${priceText}
                    </div>
                </a>
            `;
            grid.innerHTML += cardHtml;
        });

    } catch (error) {
        console.error("渲染首頁商品失敗:", error);
        grid.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load items. Please check if backend server is running.</p>';
    }
}

/* ========================================
   基礎功能：檢查登入與 Header 渲染
   ======================================== */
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
}

// 打開右下角聊天視窗
function openMiniChat(name) {
    document.getElementById('chatTargetName').innerText = name;
    document.getElementById('miniChat').style.display = 'flex';
}
// 關閉右下角聊天視窗
function closeMiniChat() {
    document.getElementById('miniChat').style.display = 'none';
}