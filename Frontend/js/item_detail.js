document.addEventListener('DOMContentLoaded', function() {
    // 1. 模擬從 API 取得的商品數據
    const mockItem = {
        subtype: 'BUY',      // BUY, GIVEAWAY, RENT
        status: 'AVAILABLE', // AVAILABLE, RESERVED, SOLD
        price: 450,
        title: 'Calculus Textbook 9E'
    };

    renderItemData(mockItem);

    // 2. 綁定 Reserve 按鈕點擊事件 (顯示成功彈窗)
    const reserveBtn = document.getElementById('mainActionBtn');
    const modal = document.getElementById('reserveModal');

    if (reserveBtn) {
        reserveBtn.addEventListener('click', function() {
            // 如果按鈕非禁用狀態，則顯示彈窗
            if (!this.disabled) {
                console.log("Reservation request sent to chatroom...");
                modal.style.display = 'flex';
            }
        });
    }
});

/**
 * 根據商品數據渲染頁面內容與按鈕狀態
 */
function renderItemData(data) {
    const subtypeEl = document.getElementById('itemSubtype');
    const statusEl = document.getElementById('itemStatus');
    const actionBtn = document.getElementById('mainActionBtn');
    const priceDisplay = document.getElementById('itemPriceDisplay');
    const priceValue = document.getElementById('priceValue');

    subtypeEl.innerText = data.subtype;
    statusEl.innerText = data.status;

    // 處理價格格式
    if (data.subtype === 'GIVEAWAY') {
        priceDisplay.innerText = 'FREE';
        priceDisplay.classList.add('free');
    } else if (data.subtype === 'RENT') {
        priceDisplay.innerHTML = `$${data.price} <span style="font-size: 16px; color: #666; font-weight: 400;">/ day</span>`;
        priceDisplay.classList.remove('free');
    } else {
        priceValue.innerText = data.price;
        priceDisplay.classList.remove('free');
    }

    // 根據狀態渲染按鈕樣式
    if (data.status === 'AVAILABLE') {
        statusEl.style.color = 'var(--primary-purple)';
        actionBtn.innerText = 'Reserve';
        actionBtn.disabled = false;
    } else if (data.status === 'RESERVED') {
        statusEl.style.color = '#F2994A'; // 橘色
        actionBtn.innerText = 'Currently Reserved';
        actionBtn.style.backgroundColor = '#CCC';
        actionBtn.disabled = true;
    } else if (data.status === 'SOLD') {
        statusEl.style.color = '#828282'; // 灰色
        actionBtn.innerText = 'Item Sold';
        actionBtn.style.backgroundColor = '#828282';
        actionBtn.disabled = true;
    }
}

/**
 * 關閉預約成功彈窗
 */
function closeReserveModal() {
    const modal = document.getElementById('reserveModal');
    if (modal) modal.style.display = 'none';
}

// 點擊彈窗遮罩層也可關閉
window.onclick = function(event) {
    const modal = document.getElementById('reserveModal');
    if (event.target == modal) {
        closeReserveModal();
    }
}

// 模擬圖片切換函式
function nextImg() { console.log("Next Image triggered"); }
function prevImg() { console.log("Previous Image triggered"); }

document.addEventListener('DOMContentLoaded', function() {
    const reserveBtn = document.getElementById('mainActionBtn');
    const modal = document.getElementById('reserveModal');

    if (reserveBtn) {
        reserveBtn.addEventListener('click', function() {
            // 這裡未來會接妳的 API 發送申請邏輯
            console.log("Reservation request sent to chatroom...");
            
            // 顯示成功彈窗
            modal.style.display = 'flex';
        });
    }
});

// 關閉彈窗的函式
function closeReserveModal() {
    const modal = document.getElementById('reserveModal');
    modal.style.display = 'none';
}

// 點選遮罩層也可以關閉
window.onclick = function(event) {
    const modal = document.getElementById('reserveModal');
    if (event.target == modal) {
        closeReserveModal();
    }
}