import { ItemAPI } from './api.js';
import { buildISOCard, shuffleArray, clearCategoryChips, initCategoryFilter } from './items-display.js';

const state = { typeFilter: 'all', categoryId: null, search: '' };

document.addEventListener('DOMContentLoaded', async () => {
    await initCategoryFilter(id => { state.categoryId = id; loadAndRender(); });
    loadAndRender();

    document.querySelectorAll('.chip[data-type]').forEach(chip => {
        chip.addEventListener('click', function() {
            document.querySelectorAll('.chip[data-type]').forEach(c => c.classList.remove('active'));
            this.classList.add('active');
            clearCategoryChips();
            state.typeFilter = this.dataset.type;
            state.categoryId = null;
            loadAndRender();
        });
    });

    document.getElementById('searchInput')?.addEventListener('keypress', e => {
        if (e.key === 'Enter') { state.search = e.target.value.trim(); loadAndRender(); }
    });
});

async function loadAndRender() {
    const grid = document.getElementById('isoGrid');
    if (!grid) return;
    grid.innerHTML = '<p style="color:#888; grid-column:1/-1;">Loading requests...</p>';
    try {
        const params = {};
        if (state.search) params.search = state.search;
        if (state.categoryId) params.category_id = state.categoryId;

        const [wantedRes, wantedRentRes] = await Promise.all([
            state.typeFilter !== 'wanted_rent'
                ? ItemAPI.getDisplayItems({ ...params, item_type: 'wanted' })
                : Promise.resolve({ data: [] }),
            state.typeFilter !== 'wanted'
                ? ItemAPI.getDisplayItems({ ...params, item_type: 'wanted_rent' })
                : Promise.resolve({ data: [] })
        ]);

        let items = [...(wantedRes.data || []), ...(wantedRentRes.data || [])];
        if (state.typeFilter === 'all') {
            items = shuffleArray(items);
        }
        grid.innerHTML = '';
        if (!items.length) {
            grid.innerHTML = '<p style="color:#888; grid-column:1/-1; padding:20px 0;">No requests found.</p>';
            return;
        }
        items.forEach(item => { grid.innerHTML += buildISOCard(item); });
    } catch {
        grid.innerHTML = '<p style="color:#e74c3c; grid-column:1/-1;">Failed to load requests.</p>';
    }
}