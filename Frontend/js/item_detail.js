document.addEventListener('DOMContentLoaded', function() {
    // 模擬從後端 API 取得的商品數據
    const mockItem = {
        subtype: 'BUY',      // subtype: BUY, GIVEAWAY, RENT
        status: 'AVAILABLE', // status: AVAILABLE, RESERVED, SOLD
        title: 'Calculus Textbook 9E'
    };

    renderItemData(mockItem);
});

function renderItemData(data) {
    const subtypeEl = document.getElementById('itemSubtype');
    const statusEl = document.getElementById('itemStatus');
    const actionBtn = document.getElementById('mainActionBtn');
    const priceDisplay = document.getElementById('itemPriceDisplay');
    const priceValue = document.getElementById('priceValue');

    subtypeEl.innerText = data.subtype;
    statusEl.innerText = data.status;

    // --- 價格邏輯 ---
    if (data.subtype === 'GIVEAWAY') {
        priceDisplay.innerText = 'FREE';
        priceDisplay.classList.add('free');
    } else if (data.subtype === 'RENT') {
        priceDisplay.innerHTML = `$${data.price} <span style="font-size: 16px; color: #666;">/ day</span>`;
        priceDisplay.classList.remove('free');
    } else {
        // 預設為 BUY
        priceValue.innerText = data.price;
        priceDisplay.classList.remove('free');
    }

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