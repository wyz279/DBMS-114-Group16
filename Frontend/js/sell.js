import { ItemAPI } from './api.js';

const BASE_URL        = 'http://localhost:3000';
let   sellSelectedFiles = [];   // persistent across multiple picks

document.addEventListener('DOMContentLoaded', async function () {
    // 自動選取
    const urlParams = new URLSearchParams(window.location.search);
    const typeParam = urlParams.get('type');
    if (typeParam) {
        const typeSelect = document.getElementById('listingType');
        if (typeSelect) {
            typeSelect.value = typeParam;
            // 呼叫原本切換表單顯示的函數，讓價格欄位跟著變！
            if (typeof window.handleTypeChange === 'function') {
                window.handleTypeChange();
            }
        }
    }

    const user = JSON.parse(localStorage.getItem('currentUser'));
    if (!user) {
        document.getElementById('loginRequired').style.display = 'block';
        document.getElementById('sellContainer').style.display = 'none';
        return;
    }

    await loadCategories();
    handleTypeChange();

    document.getElementById('uploadBox')?.addEventListener('click', openFilePicker);

    // Remove-button delegation (works for dynamically rendered buttons)
    document.getElementById('sellImagePreviewContainer')?.addEventListener('click', e => {
        const btn = e.target.closest('button[data-remove-idx]');
        if (!btn) return;
        sellSelectedFiles.splice(parseInt(btn.dataset.removeIdx, 10), 1);
        renderSellImages();
    });

    document.getElementById('listingType')?.addEventListener('change', handleTypeChange);
    document.getElementById('sellForm')?.addEventListener('submit', handleSubmit);
});

// ── File picker (dynamic input — avoids FileList invalidation issues) ──
function openFilePicker() {
    const remaining = 5 - sellSelectedFiles.length;
    if (remaining <= 0) {
        alert('Maximum 5 images reached. Remove one to add more.');
        return;
    }
    const input = document.createElement('input');
    input.type   = 'file';
    input.multiple = true;
    input.accept = 'image/*';
    input.style.cssText = 'position:fixed;top:-9999px;left:-9999px;';
    document.body.appendChild(input);

    input.addEventListener('change', () => {
        const selected = Array.from(input.files);   // copy refs before element removal
        const toAdd    = selected.slice(0, remaining);
        if (selected.length > remaining) {
            alert(`Maximum 5 images total. Only ${remaining} more image(s) were added.`);
        }
        sellSelectedFiles.push(...toAdd);
        document.body.removeChild(input);           // detach element; File refs remain valid
        renderSellImages();
    });
    input.click();
}

// ── Image thumbnail grid ──────────────────────────────────────
function renderSellImages() {
    const container = document.getElementById('sellImagePreviewContainer');
    if (!container) return;
    container.innerHTML = '';

    sellSelectedFiles.forEach((file, idx) => {
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:relative;display:inline-block;';
        wrap.innerHTML = `
            <img src="${URL.createObjectURL(file)}"
                 style="width:80px;height:80px;object-fit:cover;border-radius:8px;
                        border:2px solid var(--primary-purple);">
            <button type="button" data-remove-idx="${idx}"
                style="position:absolute;top:-7px;right:-7px;width:20px;height:20px;
                       border-radius:50%;background:#e74c3c;color:white;border:none;
                       cursor:pointer;font-size:14px;line-height:1;
                       display:flex;align-items:center;justify-content:center;
                       box-shadow:0 1px 4px rgba(0,0,0,0.25);">×</button>`;
        container.appendChild(wrap);
    });

    const hint = document.getElementById('uploadBoxHint');
    if (hint) hint.textContent = sellSelectedFiles.length > 0
        ? `${sellSelectedFiles.length} image(s) — click to add more`
        : 'Click to add images';
}

// ── Categories ────────────────────────────────────────────────
async function loadCategories() {
    const select = document.getElementById('categorySelect');
    if (!select) return;
    try {
        const categories = await ItemAPI.getCategories();
        const parents     = categories.filter(c => c.parent_id === null);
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
                const opt       = document.createElement('option');
                opt.value       = child.category_id;
                opt.textContent = child.category_name;
                group.appendChild(opt);
            });
            select.appendChild(group);
        });
    } catch (err) {
        console.error('Failed to load categories:', err);
        select.innerHTML = '<option value="">Failed to load categories</option>';
    }
}

// ── Listing type UI ───────────────────────────────────────────
function handleTypeChange() {
    const typeSelect = document.getElementById('listingType');
    if (!typeSelect) return;
    const type = typeSelect.value;

    const depositGroup        = document.getElementById('depositGroup');
    const normalPriceInput    = document.getElementById('normalPriceInput');
    const isoPriceInput       = document.getElementById('isoPriceInput');
    const isoRentDepositGroup = document.getElementById('isoRentDepositGroup');
    const priceLabel          = document.getElementById('priceLabel');
    const priceVal            = document.getElementById('priceVal');

    depositGroup.style.display        = 'none';
    normalPriceInput.style.display    = 'block';
    isoPriceInput.style.display       = 'none';
    isoRentDepositGroup.style.display = 'none';
    priceLabel.innerText              = 'Price (TWD)';
    priceVal.readOnly                 = false;
    priceVal.style.backgroundColor    = '';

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

// ── Submit ────────────────────────────────────────────────────
async function handleSubmit(e) {
    e.preventDefault();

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
    const isISO       = type === 'iso_buy' || type === 'iso_rent';

    if (!title)      { alert('Please enter a title.');     return; }
    if (!categoryId) { alert('Please select a category.'); return; }
    if (!isISO && sellSelectedFiles.length === 0) {
        alert('Please upload at least 1 image.');
        return;
    }

    const formData = new FormData();
    formData.append('title',       title);
    formData.append('category_id', categoryId);
    formData.append('description', description);
    formData.append('user_id',     user.user_id);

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
            formData.append('item_type',  'rent');
            formData.append('daily_rent', dailyRent);
            formData.append('deposit',    deposit || 0);
            break;
        }
        case 'iso_buy': {
            const min = document.getElementById('isoMin').value;
            const max = document.getElementById('isoMax').value;
            if (!min || !max) { alert('Please enter a budget range.'); return; }
            formData.append('item_type', 'wanted');
            formData.append('price_min', min);
            formData.append('price_max', max);
            break;
        }
        case 'iso_rent': {
            const rentMin = document.getElementById('isoMin').value;
            const rentMax = document.getElementById('isoMax').value;
            const depMin  = document.getElementById('isoDepositMin').value;
            const depMax  = document.getElementById('isoDepositMax').value;
            if (!rentMin || !rentMax) { alert('Please enter a daily rent budget range.'); return; }
            formData.append('item_type',      'wanted_rent');
            formData.append('daily_rent_min', rentMin);
            formData.append('daily_rent_max', rentMax);
            formData.append('deposit_min',    depMin || 0);
            formData.append('deposit_max',    depMax || 0);
            break;
        }
        default:
            alert('Invalid listing type.');
            return;
    }

    sellSelectedFiles.forEach(f => formData.append('images', f));

    const submitBtn = document.querySelector('.btn-submit-item');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Uploading...'; }

    try {
        const response = await fetch(`${BASE_URL}/items`, {
            method:  'POST',
            headers: { 'Authorization': `jwt ${token}` },
            body:    formData
        });

        if (response.status === 401) {
            alert('Your session has expired. Please log in again.');
            localStorage.removeItem('jwtToken');
            localStorage.removeItem('currentUser');
            window.location.href = 'auth.html';
            return;
        }

        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            alert(`Upload failed: ${result.error || response.statusText}`);
            return;
        }

        if (result.success) {
            const banner = document.createElement('div');
            banner.textContent = 'Item posted successfully! Redirecting...';
            banner.style.cssText = `
                position:fixed;top:20px;left:50%;transform:translateX(-50%);
                background:#4CAF50;color:white;padding:16px 32px;
                border-radius:10px;font-size:16px;font-weight:700;
                box-shadow:0 4px 20px rgba(0,0,0,0.2);z-index:9999;`;
            document.body.appendChild(banner);
            setTimeout(() => { window.location.href = 'index.html'; }, 2500);
        } else {
            alert('Failed to post item: ' + (result.error || 'Unknown error'));
        }
    } catch (err) {
        console.error('POST /items failed:', err);
        alert('Connection failed. Please check if the backend server is running.');
    } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Post Now'; }
    }
}