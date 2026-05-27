import { ItemAPI } from './api.js';

document.addEventListener('DOMContentLoaded', async function () {
    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (!user) {
        document.getElementById('loginRequired').style.display = 'block';
        document.getElementById('sellContainer').style.display = 'none';
        return;
    }

    // 動態載入分類到下拉選單
    await loadCategories();

    // 初始化 Listing Type 的 UI 狀態
    handleTypeChange();

    // 圖片上傳
    const uploadBox = document.getElementById('uploadBox');
    const fileInput = document.getElementById('fileInput');
    if (uploadBox && fileInput) {
        uploadBox.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', function () {
            if (this.files.length > 0) {
                uploadBox.querySelector('span').textContent = `${this.files.length} image(s) selected`;
            }
        });
    }

    // Listing Type 
    document.getElementById('listingType')?.addEventListener('change', handleTypeChange);

    document.getElementById('sellForm')?.addEventListener('submit', handleSubmit);
});

// ========== 動態載入分類 ==========
async function loadCategories() {
    const select = document.getElementById('categorySelect');
    if (!select) return;

    try {
        const categories = await ItemAPI.getCategories();

        // 父子分類
        const parents = categories.filter(c => c.parent_id === null);
        const childrenMap = {};
        categories.forEach(c => {
            if (c.parent_id !== null) {
                if (!childrenMap[c.parent_id]) childrenMap[c.parent_id] = [];
                childrenMap[c.parent_id].push(c);
            }
        });

        select.innerHTML = '<option value="">Select Category</option>';
        parents.forEach(parent => {
            const children = childrenMap[parent.category_id] || [];
            if (children.length === 0) return;
            const group = document.createElement('optgroup');
            group.label = parent.category_name;
            children.forEach(child => {
                const opt = document.createElement('option');
                opt.value = child.category_id;
                opt.textContent = child.category_name;
                group.appendChild(opt);
            });
            select.appendChild(group);
        });
    } catch (err) {
        console.error('載入分類失敗:', err);
        select.innerHTML = '<option value="">Failed to load categories</option>';
    }
}

// ========== Listing Type 切換 UI 顯示 ==========
function handleTypeChange() {
    const typeSelect = document.getElementById('listingType');
    if (!typeSelect) return;

    const type = typeSelect.value;

    // 取得所有需要控制的元素
    const depositGroup       = document.getElementById('depositGroup');
    const normalPriceInput   = document.getElementById('normalPriceInput');
    const isoPriceInput      = document.getElementById('isoPriceInput');
    const isoRentDepositGroup = document.getElementById('isoRentDepositGroup');
    const priceLabel         = document.getElementById('priceLabel');
    const priceVal           = document.getElementById('priceVal');

    // 重置所有狀態
    depositGroup.style.display       = 'none';
    normalPriceInput.style.display   = 'block';
    isoPriceInput.style.display      = 'none';
    isoRentDepositGroup.style.display = 'none';
    priceLabel.innerText             = 'Price (TWD)';
    priceVal.readOnly                = false;
    priceVal.style.backgroundColor   = '';

    // 依據類型設定 UI
    switch (type) {
        case 'rent':
            depositGroup.style.display = 'block';
            priceLabel.innerText = 'Daily Rent Fee (TWD)';
            break;

        case 'iso_buy':
            normalPriceInput.style.display = 'none';
            isoPriceInput.style.display    = 'flex';
            priceLabel.innerText = 'Budget Range (TWD)';
            break;

        case 'iso_rent':
            normalPriceInput.style.display    = 'none';
            isoPriceInput.style.display       = 'flex';
            isoRentDepositGroup.style.display = 'block';  
            priceLabel.innerText = 'Daily Rent Budget (TWD)';  
            break;

        case 'giveaway':
            priceLabel.innerText           = 'Price (Free)';
            priceVal.value                 = 0;
            priceVal.readOnly              = true;
            priceVal.style.backgroundColor = '#eee';
            break;

    }
}

window.handleTypeChange = handleTypeChange;

// ========== 表單提交 → POST /items ==========
async function handleSubmit(e) {
    e.preventDefault();

    // 確認登入與 JWT
    const user  = JSON.parse(localStorage.getItem('currentUser'));
    const token = localStorage.getItem('jwtToken');
    if (!user || !token) {
        alert('Please log in to post an item.');
        window.location.href = 'auth.html';
        return;
    }

    const type        = document.getElementById('listingType').value;
    const title       = document.getElementById('itemTitle').value.trim();
    const categoryId  = document.getElementById('categorySelect').value;
    const description = document.querySelector('#sellForm textarea')?.value.trim() || '';
    const files       = document.getElementById('fileInput').files;

    if (!title)      { alert('Please enter a title.');     return; }
    if (!categoryId) { alert('Please select a category.'); return; }

    // 組裝 FormData
    const formData = new FormData();
    formData.append('title',       title);
    formData.append('category_id', categoryId);
    formData.append('description', description);
    formData.append('user_id',     user.user_id);  // JWT 驗證通過後後端仍需 user_id 存入 DB

    // 依 listing type 對應後端 item_type 與價格欄位
    switch (type) {
        case 'buy':
            formData.append('item_type', 'sale');
            formData.append('price', document.getElementById('priceVal').value || 0);
            break;

        case 'giveaway':
            formData.append('item_type', 'sale');
            formData.append('price', 0);
            break;

        case 'rent': {
            const dailyRent = document.getElementById('priceVal').value;
            const deposit   = document.getElementById('depositVal').value;
            if (!dailyRent) { alert('Please enter a daily rent fee.'); return; }
            formData.append('item_type',   'rent');
            formData.append('daily_rent',  dailyRent);
            formData.append('deposit',     deposit || 0);
            break;
        }

        case 'iso_buy': {
            const min = document.getElementById('isoMin').value;
            const max = document.getElementById('isoMax').value;
            if (!min || !max) { alert('Please enter a budget range.'); return; }
            formData.append('item_type',  'wanted');
            formData.append('price_min',  min);
            formData.append('price_max',  max);
            break;
        }

        case 'iso_rent': {
            const rentMin    = document.getElementById('isoMin').value;
            const rentMax    = document.getElementById('isoMax').value;
            const depMin     = document.getElementById('isoDepositMin').value;
            const depMax     = document.getElementById('isoDepositMax').value;
            if (!rentMin || !rentMax) { alert('Please enter a daily rent budget range.'); return; }
            formData.append('item_type',        'wanted_rent');
            formData.append('daily_rent_min',   rentMin);
            formData.append('daily_rent_max',   rentMax);
            formData.append('deposit_min',      depMin || 0);
            formData.append('deposit_max',      depMax || 0);
            break;
        }

        default:
            alert('Invalid listing type.');
            return;
    }

    for (const file of files) {
        formData.append('images', file);
    }

    // 鎖定提交按鈕，防止重複送出
    const submitBtn = document.querySelector('.btn-submit-item');
    if (submitBtn) {
        submitBtn.disabled    = true;
        submitBtn.textContent = 'Uploading...';
    }

    try {
        const response = await fetch('http://localhost:3000/items', {
            method: 'POST',
            headers: {
                'Authorization': `jwt ${token}`
            },
            body: formData
        });

        if (response.status === 401) {
            alert('Your session has expired. Please log in again.');
            localStorage.removeItem('jwtToken');
            localStorage.removeItem('currentUser');
            window.location.href = 'auth.html';
            return;
        }

        if (!response.ok) {
            const errorText = await response.text();
            alert(`Upload failed (${response.status}): ${errorText}`);
            return;
        }

        const result = await response.json();
        console.log('伺服器回傳：', result); 
        if (result.success) {
            const banner = document.createElement('div');
            banner.textContent = 'Item posted successfully! Redirecting...';
            banner.style.cssText = `
                position: fixed; top: 20px; left: 50%; transform: translateX(-50%);
                background: #4CAF50; color: white; padding: 16px 32px;
                border-radius: 10px; font-size: 16px; font-weight: 700;
                box-shadow: 0 4px 20px rgba(0,0,0,0.2); z-index: 9999;
            `;
            document.body.appendChild(banner);
            setTimeout(() => { window.location.href = 'index.html'; }, 2500);
        } else {
            alert('Failed to post item: ' + (result.error || 'Unknown error'));
        }
    } catch (err) {
        console.error('POST /items 失敗:', err);
        alert('Connection failed. Please check if the backend server is running.');
    } finally {
        if (submitBtn) {
            submitBtn.disabled    = false;
            submitBtn.textContent = 'Post Now';
        }
    }
}