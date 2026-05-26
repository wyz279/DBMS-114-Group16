import { ItemAPI } from './api.js';
import { buildProductCard, shuffleArray, clearCategoryChips, initCategoryFilter } from './items-display.js';

const state = { sort: 'random', categoryId: null, search: '' };

document.addEventListener('DOMContentLoaded', async () => {
    await initCategoryFilter(id => { state.categoryId = id; fetchAndRender(); });
    fetchAndRender();

    document.querySelector('.chip[data-action="all"]')?.addEventListener('click', function() {
        activateSortChip(this);
        clearCategoryChips();
        resetPriceSortBtn();
        state.sort = 'random';
        state.categoryId = null;
        fetchAndRender();
    });

    document.querySelector('.chip[data-action="latest"]')?.addEventListener('click', function() {
        activateSortChip(this);
        state.sort = 'latest';
        fetchAndRender();
    });

    const priceBtn = document.getElementById('priceSort');
    if (priceBtn) {
        priceBtn.addEventListener('click', function() {
            activateSortChip(this);
            const icon = this.querySelector('i');
            const order = this.getAttribute('data-order');
            if (order === 'none' || order === 'desc') {
                this.setAttribute('data-order', 'asc');
                if (icon) icon.className = 'fas fa-caret-down sort-icon';
                state.sort = 'price_asc';
            } else {
                this.setAttribute('data-order', 'desc');
                if (icon) icon.className = 'fas fa-caret-up sort-icon';
                state.sort = 'price_desc';
            }
            fetchAndRender();
        });
    }

    document.getElementById('searchInput')?.addEventListener('keypress', e => {
        if (e.key === 'Enter') { state.search = e.target.value.trim(); fetchAndRender(); }
    });
});

function activateSortChip(btn) {
    document.querySelectorAll('.chip[data-action], #priceSort').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
}

function resetPriceSortBtn() {
    const btn = document.getElementById('priceSort');
    if (!btn) return;
    btn.setAttribute('data-order', 'none');
    const icon = btn.querySelector('i');
    if (icon) icon.className = 'fas fa-sort sort-icon';
}

async function fetchAndRender() {
    const grid = document.getElementById('productGrid');
    if (!grid) return;
    grid.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading items...</p>';
    try {
        const params = { item_type: 'sale' };
        if (state.search) params.search = state.search;
        if (state.categoryId) params.category_id = state.categoryId;
        if (state.sort === 'price_asc') params.sort = 'price_low';
        else if (state.sort === 'price_desc') params.sort = 'price_high';

        const response = await ItemAPI.getDisplayItems(params);
        let items = (response.data || []).filter(item => Number(item.p1) > 0);
        if (state.sort === 'random') items = shuffleArray(items);

        grid.innerHTML = '';
        if (!items.length) {
            grid.innerHTML = '<p style="color:#888; grid-column:1/-1; padding:20px 0;">No items found.</p>';
            return;
        }
        items.forEach(item => { grid.innerHTML += buildProductCard(item); });
    } catch {
        grid.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load items.</p>';
    }
}