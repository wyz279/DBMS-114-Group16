import { ItemAPI } from './api.js';

const BASE_BACKEND = 'http://localhost:3000';
const params       = new URLSearchParams(window.location.search);
const ITEM_ID      = params.get('id');
const ITEM_TYPE    = params.get('type');

let itemImages     = [];
let currentImgIdx  = 0;
let currentItem    = null;

const STATUS_COLORS = {
    AVAILABLE: 'var(--primary-purple)',
    RESERVED:  '#F2994A',
    RENTING:   '#2F80ED',
    COMPLETED: '#828282'
};

document.addEventListener('DOMContentLoaded', async () => {
    renderHeader();

    if (!ITEM_ID || !ITEM_TYPE) { showError("Invalid item URL."); return; }

    try {
        const res = await ItemAPI.getItemDetail(ITEM_ID, ITEM_TYPE);
        if (!res.success) throw new Error(res.error || "Item not found");
        currentItem = res.data;
        renderAll(currentItem);
    } catch (err) {
        showError("Failed to load item. Please check if the backend is running.");
        console.error(err);
    }
});

function renderHeader() {
    const area = document.getElementById('headerActions');
    if (!area) return;
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (user) {
        area.innerHTML = `
            <div style="display:flex;align-items:center;gap:15px;">
                <a href="profile.html" style="text-decoration:none;">
                    <img src="${user.avatar_url || 'https://via.placeholder.com/35'}"
                         style="width:35px;height:35px;border-radius:50%;border:2px solid var(--primary-purple);object-fit:cover;">
                </a>
                <a href="sell.html" class="btn-sell">Sell & Share</a>
            </div>`;
    } else {
        area.innerHTML = `<a href="auth.html" class="btn-sell">Login / Register</a>`;
    }
}

function renderAll(item) {
    renderCarousel(item.images || []);
    renderTagAndStatus(item);
    renderTitleAndDate(item);
    renderPrice(item);
    renderDescription(item);
    renderSeller(item);
    renderActionButton(item);
    const container = document.getElementById('itemContainer');
    if (container) container.style.visibility = 'visible';
}

// 圖片輪播
function renderCarousel(images) {
    itemImages     = images;
    currentImgIdx  = 0;
    const imgEl    = document.getElementById('itemImg');
    const dotsEl   = document.querySelector('.carousel-dots');
    const leftBtn  = document.querySelector('.arrow-btn.left');
    const rightBtn = document.querySelector('.arrow-btn.right');

    if (images.length === 0) {
        const isISO = ITEM_TYPE === 'wanted' || ITEM_TYPE === 'wanted_rent';
        const container = document.querySelector('.main-img-container');

        container.innerHTML = isISO
            ? `<div style="width:100%;height:100%;display:flex;flex-direction:column;
                align-items:center;justify-content:center;
                background:linear-gradient(135deg,#f0edfa 0%,#e4d9f5 100%);
                border-radius:4px;gap:16px;">
                <i class="fas fa-search" style="font-size:72px;color:#c4b5f4;"></i>
                <span style="color:#9a82d4;font-weight:700;font-size:18px;letter-spacing:2px;">
                    ISO REQUEST
                </span>
            </div>`
            : `<div style="width:100%;height:100%;display:flex;flex-direction:column;
                align-items:center;justify-content:center;
                background:#f5f5f7;border-radius:4px;gap:12px;">
                <i class="fas fa-image" style="font-size:64px;color:#ddd;"></i>
                <span style="color:#bbb;font-size:14px;">No Image Available</span>
            </div>`;

        dotsEl.innerHTML = '';
        leftBtn.style.display = rightBtn.style.display = 'none';
        return;
    }

        imgEl.src = `${BASE_BACKEND}/uploads/${images[0]}`;
        imgEl.style.display = '';

    dotsEl.innerHTML = images.map((_, i) =>
        `<span class="dot ${i === 0 ? 'active' : ''}" style="cursor:pointer" onclick="goToImg(${i})"></span>`
    ).join('');

    const showArrows = images.length > 1;
    leftBtn.style.display  = showArrows ? '' : 'none';
    rightBtn.style.display = showArrows ? '' : 'none';
}

window.goToImg = function(idx) {
    currentImgIdx = idx;
    document.getElementById('itemImg').src = `${BASE_BACKEND}/uploads/${itemImages[idx]}`;
    document.querySelectorAll('.dot').forEach((d, i) => d.classList.toggle('active', i === idx));
};
window.nextImg = () => goToImg((currentImgIdx + 1) % itemImages.length);
window.prevImg = () => goToImg((currentImgIdx - 1 + itemImages.length) % itemImages.length);

function renderTagAndStatus(item) {
    const labelMap = {
        sale:        Number(item.p1) === 0 ? 'GIVEAWAY' : 'BUY',
        rent:        'RENT',
        wanted:      'BUY REQUEST',
        wanted_rent: 'RENT REQUEST'
    };
    document.getElementById('itemSubtype').innerText = labelMap[item.item_type] || item.item_type.toUpperCase();

    const rawStatus    = item.status || 'Open';
    const statusDisplay = rawStatus === 'Open' ? 'AVAILABLE' : rawStatus.toUpperCase();
    const statusEl     = document.getElementById('itemStatus');
    statusEl.innerText = statusDisplay;
    statusEl.style.color = STATUS_COLORS[statusDisplay] || '#333';
}

function renderTitleAndDate(item) {
    document.querySelector('.item-title').innerText = item.title || 'Untitled';
    const date = new Date(item.create_date);
    document.querySelector('.post-on').innerText =
        `Post on: ${date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`;
}

function renderPrice(item) {
    const el = document.getElementById('itemPriceDisplay');
    switch (item.item_type) {
        case 'sale':
            el.innerHTML = Number(item.p1) === 0
                ? '<span style="color:var(--primary-purple)">FREE</span>'
                : `$<span id="priceValue">${item.p1}</span>`;
            break;
        case 'rent':
            el.innerHTML = `$${item.p1} <span style="font-size:16px;color:#666;font-weight:400;">/ day</span>
                            <br><span style="font-size:16px;color:#888;font-weight:400;">Deposit: $${item.p2}</span>`;
            break;
        case 'wanted':
            el.innerHTML = `Budget: $${item.p1} <span style="font-weight:400">—</span> $${item.p2}`;
            break;
        case 'wanted_rent':
            el.innerHTML = `Budget: $${item.p1} — $${item.p2} <span style="font-size:16px;color:#666;font-weight:400;">/ day</span>`;
            break;
    }
}

function renderDescription(item) {
    document.querySelector('.description-block p').innerText =
        item.description || 'No description provided.';
}

function renderSeller(item) {
    const isISO     = item.item_type === 'wanted' || item.item_type === 'wanted_rent';
    const avatar    = item.seller_avatar || 'https://via.placeholder.com/50';
    const name      = item.seller_name   || 'Unknown';
    const rating    = item.seller_rating || '0.0';
    const reviewCnt = item.seller_review_count || 0;

    const sellerBox = document.getElementById('sellerBox');
    sellerBox.innerHTML = `
        <div class="seller-profile-link" style="cursor:pointer;">
            <div class="seller-avatar-s">
                <img src="${avatar}" alt="Avatar"
                     onerror="this.src='https://via.placeholder.com/50'">
            </div>
            <div class="seller-text">
                <div class="seller-name">${name}</div>
                <div class="seller-rating">
                    <i class="fas fa-star"></i> ${rating} (${reviewCnt} Reviews)
                </div>
            </div>
        </div>
        <button class="chat-btn-purple">
            <i class="fas fa-comment-dots"></i> ${isISO ? 'Contact' : 'Chat'}
        </button>`;

    sellerBox.querySelector('.seller-profile-link').onclick =
        () => location.href = `user_profile.html?id=${item.seller_id}`;

    sellerBox.querySelector('.chat-btn-purple').onclick =
        () => handleChatClick(item);
}

async function handleChatClick(item) {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser) {
        alert("Please log in to chat.");
        location.href = 'auth.html';
        return;
    }
    const myId = String(currentUser.user_id || currentUser.id);
    if (myId === String(item.seller_id)) {
        alert("This is your own listing.");
        return;
    }

    const priceText = (() => {
        if (item.item_type === 'sale')        return Number(item.p1) === 0 ? 'FREE' : `$${item.p1}`;
        if (item.item_type === 'rent')        return `$${item.p1} / day`;
        if (item.item_type === 'wanted')      return `Budget $${item.p1} – $${item.p2}`;
        if (item.item_type === 'wanted_rent') return `Budget $${item.p1} – $${item.p2} / day`;
        return '';
    })();

    sessionStorage.setItem('chatItemContext', JSON.stringify({
        item_id:    item.item_id,
        item_type:  item.item_type,
        item_title: item.title,
        item_price: priceText,
        seller_id:  item.seller_id,
        seller_name: item.seller_name
    }));
    location.href = 'profile.html#chat';
}

async function handleISOResponse(item) {
    const currentUser = JSON.parse(localStorage.getItem('currentUser'));
    if (!currentUser) { alert("Please log in."); location.href = 'auth.html'; return; }

    const myId   = String(currentUser.user_id || currentUser.id);
    const myName = currentUser.nickname || currentUser.username || 'User';

    if (myId === String(item.seller_id)) {
        alert("This is your own listing.");
        return;
    }

    try {
        const token = localStorage.getItem('jwtToken');
        const res   = await fetch(`http://localhost:3000/chatroom/iso/respond`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body:    JSON.stringify({
                iso_poster_id:  item.seller_id,
                responder_id:   myId,
                responder_name: myName,
                item_id:        item.item_id,
                item_type:      item.item_type,
                item_title:     item.title
            })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        sessionStorage.setItem('openChatroomId', String(data.chatroom_id));
        location.href = 'profile.html#chat';
    } catch (err) {
        console.error("ISO response failed:", err);
        alert("Failed to send response. Please try again.");
    }
}

function renderActionButton(item) {
    const btn   = document.getElementById('mainActionBtn');
    const isISO = item.item_type === 'wanted' || item.item_type === 'wanted_rent';

    if (isISO) {
        btn.style.display = '';
        btn.disabled      = false;
        btn.style.backgroundColor = '';
        btn.innerText = item.item_type === 'wanted' ? 'I can sell' : 'I can rent';
        btn.onclick   = () => handleISOResponse(item);
        return;
    }
    
    const statusMap = {
        Open:      { text: 'Reserve',            disabled: false, bg: ''        },
        Reserved:  { text: 'Currently Reserved', disabled: true,  bg: '#CCC'    },
        Renting:   { text: 'Currently Renting',  disabled: true,  bg: '#CCC'    },
        Completed: { text: 'Item Sold',           disabled: true,  bg: '#828282' }
    };
    const s = statusMap[item.status || 'Open'] || statusMap['Open'];
    btn.innerText         = s.text;
    btn.disabled          = s.disabled;
    btn.style.backgroundColor = s.bg;

    btn.onclick = async () => {
        if (btn.disabled) return;
        const currentUser = JSON.parse(localStorage.getItem('currentUser'));
        if (!currentUser) { alert("Please log in."); location.href = 'auth.html'; return; }

        await sendReserveRequest(item, currentUser);
    };
}

async function sendReserveRequest(item, currentUser) {
    const modal = document.getElementById('reserveModal');
    try {
        const token  = localStorage.getItem('jwtToken');
        const myId   = currentUser.user_id || currentUser.id;
        const myName = currentUser.username || currentUser.nickname || 'Buyer';

        const res = await fetch(`http://localhost:3000/chatroom/reserve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `jwt ${token}` },
            body: JSON.stringify({
                seller_id:  item.seller_id,
                buyer_id:   myId,
                buyer_name: myName,
                item_id:    item.item_id,
                item_type:  item.item_type,
                item_title: item.title
            })
        });
        const data = await res.json();
        if (!data.success) throw new Error(data.error);

        sessionStorage.setItem('openChatroomId', String(data.chatroom_id));
        modal.style.display = 'flex';
    } catch (err) {
        console.error("Reserve failed:", err);
        alert("Failed to send reservation. Please try again.");
    }
}

window.closeReserveModal = () => {
    document.getElementById('reserveModal').style.display = 'none';
    location.href = 'profile.html#chat';
};
window.onclick = e => {
    const modal = document.getElementById('reserveModal');
    if (e.target === modal) window.closeReserveModal();
};

function showError(msg) {
    const container = document.getElementById('itemContainer');
    if (container) {
        container.innerHTML = `<p style="color:#e74c3c;padding:40px;font-size:18px;">${msg}</p>`;
        container.style.visibility = 'visible';
    }
}