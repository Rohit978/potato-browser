// POTATO Browser - Tab Groups
class TabGroups {
    constructor(app) {
        this.app = app;
        this.groups = JSON.parse(localStorage.getItem('potato_tab_groups')) || {};
        this.colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

        this.init();
    }

    init() {
        // Add context menu for tab grouping
        this.createGroupMenu();
    }

    createGroupMenu() {
        this.menu = document.createElement('div');
        this.menu.className = 'tab-group-menu';
        this.menu.innerHTML = `
            <div class="group-menu-header">Add to Group</div>
            <div class="group-menu-items"></div>
            <div class="group-menu-new">
                <input type="text" placeholder="New group name..." class="group-name-input">
                <div class="group-colors"></div>
                <button class="group-create-btn">Create</button>
            </div>
        `;
        document.body.appendChild(this.menu);

        // Populate color options
        const colorsDiv = this.menu.querySelector('.group-colors');
        this.colors.forEach(color => {
            const colorBtn = document.createElement('button');
            colorBtn.className = 'group-color-btn';
            colorBtn.style.background = color;
            colorBtn.dataset.color = color;
            colorBtn.addEventListener('click', () => {
                this.menu.querySelectorAll('.group-color-btn').forEach(b => b.classList.remove('selected'));
                colorBtn.classList.add('selected');
            });
            colorsDiv.appendChild(colorBtn);
        });

        // Create group button
        this.menu.querySelector('.group-create-btn').addEventListener('click', () => {
            const name = this.menu.querySelector('.group-name-input').value.trim();
            const color = this.menu.querySelector('.group-color-btn.selected')?.dataset.color || this.colors[0];
            if (name) {
                this.createGroup(name, color);
                this.hideMenu();
            }
        });

        // Close on outside click
        document.addEventListener('click', (e) => {
            if (!this.menu.contains(e.target) && !e.target.closest('.tab')) {
                this.hideMenu();
            }
        });
    }

    showMenu(tabId, x, y) {
        this.currentTabId = tabId;
        this.menu.style.left = `${x}px`;
        this.menu.style.top = `${y}px`;

        // Populate existing groups
        const itemsDiv = this.menu.querySelector('.group-menu-items');
        itemsDiv.innerHTML = '';

        Object.entries(this.groups).forEach(([name, group]) => {
            const item = document.createElement('div');
            item.className = 'group-menu-item';
            item.innerHTML = `
                <span class="group-dot" style="background: ${group.color}"></span>
                <span>${name}</span>
            `;
            item.addEventListener('click', () => {
                this.addTabToGroup(tabId, name);
                this.hideMenu();
            });
            itemsDiv.appendChild(item);
        });

        this.menu.classList.add('open');
    }

    hideMenu() {
        this.menu.classList.remove('open');
        this.menu.querySelector('.group-name-input').value = '';
    }

    createGroup(name, color) {
        this.groups[name] = { color, tabs: [], collapsed: false };
        this.save();
        if (this.currentTabId) {
            this.addTabToGroup(this.currentTabId, name);
        }
    }

    addTabToGroup(tabId, groupName) {
        // Remove from other groups first
        Object.values(this.groups).forEach(g => {
            g.tabs = g.tabs.filter(id => id !== tabId);
        });

        this.groups[groupName].tabs.push(tabId);
        this.save();
        this.render();
    }

    render() {
        const container = document.getElementById('tabsContainer');

        // Add group indicators to tabs
        container.querySelectorAll('.tab').forEach(tabEl => {
            const tabId = parseInt(tabEl.dataset.tabId);
            tabEl.querySelector('.tab-group-indicator')?.remove();

            for (const [name, group] of Object.entries(this.groups)) {
                if (group.tabs.includes(tabId)) {
                    const indicator = document.createElement('div');
                    indicator.className = 'tab-group-indicator';
                    indicator.style.background = group.color;
                    indicator.title = name;
                    tabEl.prepend(indicator);
                    break;
                }
            }
        });
    }

    save() {
        localStorage.setItem('potato_tab_groups', JSON.stringify(this.groups));
    }
}

export { TabGroups };
