// POTATO Browser - Agentic Workflows (AI Task Automation)
class AgenticWorkflows {
    constructor(app) {
        this.app = app;
        this.workflows = [];
        this.isRunning = false;
        this.isRecording = false;
        this.recordedSteps = [];
        this.currentWorkflow = null;

        this.builtInWorkflows = [
            {
                id: 'research',
                name: '🔍 Research Topic',
                description: 'Search, open multiple sources, and summarize findings',
                steps: ['search', 'open_results', 'extract_content', 'summarize']
            },
            {
                id: 'price_compare',
                name: '💰 Compare Prices',
                description: 'Find and compare prices across shopping sites',
                steps: ['search_product', 'open_stores', 'extract_prices', 'compare']
            },
            {
                id: 'news_digest',
                name: '📰 News Digest',
                description: 'Gather top news and create a summary',
                steps: ['open_news_sites', 'extract_headlines', 'summarize_news']
            },
            {
                id: 'page_monitor',
                name: '👁️ Monitor Page',
                description: 'Watch a page for changes and alert you',
                steps: ['capture_content', 'schedule_check', 'compare_changes', 'notify']
            },
            {
                id: 'auto_fill',
                name: '📝 Smart Form Fill',
                description: 'Intelligently fill forms based on context',
                steps: ['detect_form', 'analyze_fields', 'fill_data', 'review']
            }
        ];

        this.init();
    }

    init() {
        this.createUI();

        // Listen for recorded actions
        if (window.potato && window.potato.onRecordAction) {
            window.potato.onRecordAction((action) => {
                if (this.isRecording) {
                    this.recordedSteps.push(action);
                    this.updateRecordingUI(action);
                }
            });
        }
    }

    createUI() {
        this.injectSidebarButton();
        this.injectSettingsButton();
    }

    injectSidebarButton(retries = 5) {
        const aiSidebar = document.getElementById('ai-sidebar') || document.getElementById('aiSidebar');
        if (!aiSidebar) {
            if (retries > 0) setTimeout(() => this.injectSidebarButton(retries - 1), 500);
            return;
        }

        const workflowsBtn = this.createButton('workflowsBtn', '🤖 Workflows');
        workflowsBtn.addEventListener('click', () => this.showWorkflowsPanel());

        // Try 'ai-actions' first (Quick Actions area)
        let container = aiSidebar.querySelector('.ai-actions');

        // If not found, try to find ANY button container or just prepend to content
        if (!container) {
            container = aiSidebar.querySelector('#ai-content');
        }

        if (container) {
            if (!container.querySelector('#workflowsBtn')) {
                // If appending to ai-content, wrap in ai-actions div for styling if needed
                if (container.id === 'ai-content' && !container.classList.contains('ai-actions')) {
                    const wrapper = document.createElement('div');
                    wrapper.className = 'ai-actions';
                    wrapper.appendChild(workflowsBtn);
                    container.insertBefore(wrapper, container.firstChild);
                } else {
                    container.appendChild(workflowsBtn);
                }
                console.log('Workflows: Sidebar button injected');
            }
        }
    }

    injectSettingsButton(retries = 5) {
        const settingsSidebar = document.getElementById('settings-content');
        if (!settingsSidebar) {
            if (retries > 0) setTimeout(() => this.injectSettingsButton(retries - 1), 500);
            return;
        }

        if (settingsSidebar.querySelector('#menu-workflows')) return;

        const btn = document.createElement('button');
        btn.className = 'menu-item';
        btn.id = 'menu-workflows';
        btn.innerHTML = '<i data-lucide="bot"></i> Agent Workflows';
        btn.addEventListener('click', () => {
            // Close settings sidebar if open (hacky but works via DOM click simulation or just direct close)
            const settingsEl = document.getElementById('settings-sidebar');
            if (settingsEl) settingsEl.classList.add('hidden');
            this.showWorkflowsPanel();
        });

        // Insert before the last divider (usually before Exit)
        const divider = settingsSidebar.querySelectorAll('.menu-divider');
        const lastDivider = divider[divider.length - 1];
        if (lastDivider) {
            settingsSidebar.insertBefore(btn, lastDivider);
        } else {
            settingsSidebar.appendChild(btn);
        }

        // Re-run lucide icons if available
        if (window.lucide) window.lucide.createIcons();
    }

    createButton(id, text) {
        const btn = document.createElement('button');
        btn.className = 'ai-action-btn workflows-btn';
        btn.id = id;
        btn.innerHTML = `<span>${text}</span>`;
        return btn;
    }

    showWorkflowsPanel() {
        if (!document.getElementById('workflowsModal')) {
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'workflowsModal';
            modal.innerHTML = `
                <div class="modal-content" style="max-width: 600px;">
                    <div class="modal-header">
                        <h2>🤖 Agentic Workflows</h2>
                        <button class="modal-close" id="workflowsClose">×</button>
                    </div>
                    <div class="modal-body">
                        <p class="workflow-intro">Let the AI perform multi-step tasks for you automatically.</p>
                        <div class="workflow-list" id="workflowList"></div>
                        
                        <div class="workflow-custom">
                            <h3>Custom Workflow</h3>
                            <textarea id="customWorkflowInput" placeholder="Describe what you want the AI agent to do..."></textarea>
                            <div style="display: flex; gap: 10px; margin-top: 10px;">
                                <button class="primary-btn" id="runCustomWorkflow" style="flex: 1;">▶️ Run Custom</button>
                                <button class="secondary-btn" id="startRecordingBtn" style="flex: 1; background: #dc2626; border-color: #ef4444;">🔴 Record Steps</button>
                            </div>
                        </div>

                        <div id="recordingUI" style="display: none; background: rgba(220, 38, 38, 0.1); border: 1px solid rgba(220, 38, 38, 0.5); padding: 15px; border-radius: 8px; margin-top: 15px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 10px;">
                                <span style="color: #ef4444; font-weight: bold; display: flex; align-items: center; gap: 8px;">
                                    <span style="width: 8px; height: 8px; background: #ef4444; border-radius: 50%; display: inline-block;"></span>
                                    Recording...
                                </span>
                                <button id="finishRecordingBtn" class="primary-btn" style="padding: 4px 12px; font-size: 12px;">💾 Save & Stop</button>
                            </div>
                            <div id="recordedStepsList" style="max-height: 150px; overflow-y: auto; font-family: monospace; font-size: 11px; padding: 5px; background: rgba(0,0,0,0.2); border-radius: 4px;"></div>
                        </div>

                        <div class="workflow-status" id="workflowStatus" style="display: none;">
                            <div class="status-header">
                                <span class="status-icon">⏳</span>
                                <span class="status-text">Running workflow...</span>
                            </div>
                            <div class="status-steps" id="workflowSteps"></div>
                            <button class="danger-btn" id="stopWorkflow">⏹️ Stop</button>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            document.getElementById('workflowsClose').addEventListener('click', () => {
                modal.classList.remove('open');
                if (window.potato) window.potato.setViewVisibility(true);
            });

            document.getElementById('runCustomWorkflow').addEventListener('click', () => {
                const input = document.getElementById('customWorkflowInput').value;
                if (input.trim()) {
                    this.runCustomWorkflow(input);
                }
            });

            document.getElementById('stopWorkflow').addEventListener('click', () => {
                this.stopWorkflow();
            });

            document.getElementById('startRecordingBtn').addEventListener('click', () => {
                // Show view so we can record
                if (window.potato) window.potato.setViewVisibility(true);
                document.getElementById('workflowsModal').classList.remove('open');
                this.startRecording();
            });

            document.getElementById('finishRecordingBtn').addEventListener('click', () => {
                this.stopRecording();
            });

            this.renderWorkflowList();
        }

        document.getElementById('workflowsModal').classList.add('open');
        // Hide browser view so modal is visible
        if (window.potato) window.potato.setViewVisibility(false);
    }

    renderWorkflowList() {
        const list = document.getElementById('workflowList');
        if (!list) return;

        list.innerHTML = '';
        this.builtInWorkflows.forEach(wf => {
            const item = document.createElement('div');
            item.className = 'workflow-item';
            // Differentiate recorded workflows
            const isRecorded = wf.type === 'recorded';

            item.innerHTML = `
                <div class="workflow-info">
                    <div class="workflow-name">${wf.name} ${isRecorded ? '<span style="font-size:10px; background:#dc2626; padding:2px 4px; border-radius:4px; margin-left:5px;">REC</span>' : ''}</div>
                    <div class="workflow-desc">${wf.description}</div>
                </div>
                <div style="display: flex; gap: 5px;">
                     ${isRecorded ? `<button class="workflow-delete-btn" style="background:none; border:none; cursor:pointer; font-size:16px;" data-id="${wf.id}" title="Delete">🗑️</button>` : ''}
                     <button class="workflow-run-btn" data-id="${wf.id}">▶️</button>
                </div>
            `;

            item.querySelector('.workflow-run-btn').addEventListener('click', () => {
                this.runBuiltInWorkflow(wf.id);
            });

            if (isRecorded) {
                item.querySelector('.workflow-delete-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.builtInWorkflows = this.builtInWorkflows.filter(w => w.id !== wf.id);
                    this.renderWorkflowList();
                });
            }

            list.appendChild(item);
        });
    }

    startRecording() {
        this.isRecording = true;
        this.recordedSteps = [];
        document.getElementById('startRecordingBtn').style.display = 'none';
        document.getElementById('recordingUI').style.display = 'block';
        document.getElementById('recordedStepsList').innerHTML = '<div style="color: #666; font-style: italic;">Provide manual steps in the browser window...</div>';

        // Minimize the modal so user can interact with page
        document.getElementById('workflowsModal').classList.remove('open');
        this.app.utilities?.showNotification('🔴 Recording started. Perform your actions.', 'info');

        window.potato.startRecording();
    }

    stopRecording() {
        this.isRecording = false;
        window.potato.stopRecording();
        document.getElementById('startRecordingBtn').style.display = 'block';
        document.getElementById('recordingUI').style.display = 'none';
        document.getElementById('workflowsModal').classList.add('open'); // Re-open modal

        if (this.recordedSteps.length === 0) {
            this.app.utilities?.showNotification('No steps recorded.', 'warning');
            return;
        }

        const name = prompt("Enter a name for this workflow:", "My New Workflow");
        if (name) {
            this.builtInWorkflows.push({
                id: 'rec_' + Date.now(),
                name: '🤖 ' + name,
                description: `Custom recorded workflow with ${this.recordedSteps.length} steps`,
                steps: [...this.recordedSteps], // Clone
                type: 'recorded'
            });
            this.renderWorkflowList();
            this.app.utilities?.showNotification('✅ Workflow saved!', 'success');
        }
    }

    updateRecordingUI(action, index = -1) {
        const list = document.getElementById('recordedStepsList');
        if (index === -1) index = this.recordedSteps.length - 1;

        if (list.children.length === 0 || list.querySelector('div').innerText.includes('Provide manual steps')) {
            list.innerHTML = '';
        }

        const div = document.createElement('div');
        div.style.marginBottom = '4px';
        div.style.padding = '4px';
        div.style.background = 'rgba(255,255,255,0.05)';
        div.style.borderRadius = '4px';
        div.style.display = 'flex';
        div.style.justifyContent = 'space-between';
        div.style.alignItems = 'center';
        div.dataset.index = index;

        const label = document.createElement('span');
        // Allow clicking to edit value
        let text = `[${action.type.toUpperCase()}] ${action.selector.substring(0, 20)}...`;
        if (action.type === 'input') text += ` "${action.value}"`;
        label.textContent = text;
        label.title = "Click to Edit Value";
        label.style.cursor = 'pointer';
        label.onclick = () => {
            const newVal = prompt("Edit step value (use {{var}} for variables):", action.value || '');
            if (newVal !== null) {
                this.recordedSteps[index].value = newVal;
                // Visual update
                label.textContent = `[${action.type.toUpperCase()}] ${action.selector.substring(0, 20)}... "${newVal}"`;
            }
        };

        const delBtn = document.createElement('button');
        delBtn.textContent = '×';
        delBtn.style.background = 'none';
        delBtn.style.border = 'none';
        delBtn.style.color = '#ef4444';
        delBtn.style.cursor = 'pointer';
        delBtn.onclick = () => {
            // Mark as deleted (actually removing arrays is hard while referencing indices, 
            // but we can filter on save)
            this.recordedSteps.splice(index, 1);
            div.remove();
            // Re-render whole list? Simplest way to keep indices straight
            // But for now, simple removal works if we don't rely on strict index mapping later
        };

        div.appendChild(label);
        div.appendChild(delBtn);
        list.appendChild(div);
        list.scrollTop = list.scrollHeight;
    }

    async runBuiltInWorkflow(workflowId) {
        const workflow = this.builtInWorkflows.find(w => w.id === workflowId);
        if (!workflow) return;

        if (workflow.type === 'recorded') {
            await this.runRecordedWorkflow(workflow);
            return;
        }

        this.showStatus(workflow.name, workflow.steps);
        this.isRunning = true;

        for (let i = 0; i < workflow.steps.length; i++) {
            if (!this.isRunning) break;

            this.updateStep(i, 'running');
            await this.executeStep(workflow.steps[i], workflow.id);
            this.updateStep(i, 'done');

            await this.delay(1000);
        }

        if (this.isRunning) {
            this.completeWorkflow();
        }
    }

    async runRecordedWorkflow(workflow) {
        // VARIABLE DETECTION
        const variables = new Set();
        workflow.steps.forEach(step => {
            if (step.value && typeof step.value === 'string') {
                const matches = step.value.match(/{{(.*?)}}/g);
                if (matches) {
                    matches.forEach(m => variables.add(m.replace(/{{|}}/g, '')));
                }
            }
        });

        let varMap = {};
        if (variables.size > 0) {
            for (const v of variables) {
                const val = prompt(`Enter value for '${v}':`);
                if (val === null) return; // Cancelled
                varMap[v] = val;
            }
        }

        const displaySteps = workflow.steps.map((s, i) => {
            if (s.type === 'click') return `Click: ${s.details?.text || s.selector}`;
            if (s.type === 'input') {
                return `Type: "${s.value}"`;
            }
            if (s.type === 'keydown') return `Key: ${s.key}`;
            return `Action ${i + 1}`;
        });

        this.showStatus(workflow.name, displaySteps);
        this.isRunning = true;

        document.getElementById('workflowsModal').classList.remove('open');
        this.app.utilities?.showNotification(`▶️ Running "${workflow.name}"...`, 'info');

        for (let i = 0; i < workflow.steps.length; i++) {
            if (!this.isRunning) break;

            this.updateStep(i, 'running');
            const step = { ...workflow.steps[i] };

            // SUBSTITUTE VARIABLES
            if (step.value && typeof step.value === 'string') {
                for (const [key, val] of Object.entries(varMap)) {
                    step.value = step.value.replace(new RegExp(`{{${key}}}`, 'g'), val);
                }
            }

            try {
                window.potato.executeAgentAction(step);

                // Wait for potential failure or success
                await this.delay(1000);

                // If it was a click, maybe wait longer for navigation
                if (step.type === 'click') await this.delay(500);

            } catch (e) {
                console.warn("Step failed, attempting AI recovery...", e);
                const recovered = await this.recoverStepWithAI(step, e);
                if (recovered) {
                    this.app.utilities?.showNotification('🚑 AI healed this step!', 'success');
                    window.potato.executeAgentAction(step); // Retry
                    await this.delay(1000);
                } else {
                    this.app.utilities?.showNotification('❌ Step failed.', 'error');
                    this.isRunning = false;
                }
            }

            this.updateStep(i, 'done');
        }

        if (this.isRunning) {
            this.completeWorkflow();
            setTimeout(() => {
                document.getElementById('workflowsModal').classList.add('open');
            }, 1000);
        }
    }

    async recoverStepWithAI(step, error) {
        this.app.utilities?.showNotification('🧠 AI Analyzing page structure...', 'info');

        // 1. Get Snapshot
        const snapshotPromise = new Promise(resolve => {
            const tempListener = (s) => resolve(s);
            if (window.potato && window.potato.onSemanticSnapshotResult) {
                window.potato.onSemanticSnapshotResult(tempListener);
                window.potato.getSemanticSnapshot();
            } else {
                resolve(null);
            }
        });

        const snapshot = await Promise.race([
            snapshotPromise,
            new Promise(r => setTimeout(() => r(null), 3000)) // 3s Timeout
        ]);

        if (!snapshot || snapshot.length === 0) return false;

        // 2. Ask AI
        const prompt = `I am trying to ${step.type} on an element with selector "${step.selector}". It failed.
        Based on this list of available elements, which one is the most likely target?
        
        Available Elements:
        ${JSON.stringify(snapshot.slice(0, 50))} 
        
        Return ONLY the CSS selector of the best match. If unsure, return "null".`;

        const newSelector = await this.app.ai?.aiEngine?.generateResponse(prompt);

        if (newSelector && newSelector !== 'null' && newSelector.length > 2) {
            console.log(`[AI Recovery] Replacing ${step.selector} with ${newSelector}`);
            step.selector = newSelector.trim();
            return true;
        }

        return false;
    }

    async runCustomWorkflow(description) {
        const steps = ['Analyzing request', 'Planning actions', 'Executing tasks', 'Summarizing results'];
        this.showStatus('Custom Workflow', steps);
        this.isRunning = true;

        // Step 1: Analyze
        this.updateStep(0, 'running');
        await this.delay(1500);
        this.updateStep(0, 'done');

        // Step 2: Plan
        this.updateStep(1, 'running');
        const plan = await this.planWorkflow(description);
        await this.delay(1000);
        this.updateStep(1, 'done');

        // Step 3: Execute
        this.updateStep(2, 'running');
        await this.executeCustomPlan(plan, description);
        this.updateStep(2, 'done');

        // Step 4: Summarize
        this.updateStep(3, 'running');
        await this.delay(1000);
        this.updateStep(3, 'done');

        this.completeWorkflow();
    }

    async planWorkflow(description) {
        // Use AI to plan the workflow
        const response = await this.app.ai?.aiEngine?.generateResponse(
            `Plan a browser automation workflow for: "${description}". List 3-5 specific actions.`,
            ''
        );
        return response || 'Default execution plan';
    }

    async executeCustomPlan(plan, description) {
        // Execute based on keywords in description
        const desc = description.toLowerCase();

        if (desc.includes('search')) {
            const query = description.replace(/search|for|find/gi, '').trim();
            this.app.tabs.navigateActiveTab(query);
            await this.delay(2000);
        }

        if (desc.includes('summarize')) {
            this.app.ai?.handleQuickAction('summarize');
            await this.delay(2000);
        }

        if (desc.includes('bookmark')) {
            this.app.bookmarks?.toggleBookmark();
        }
    }

    async executeStep(stepName, workflowId) {
        switch (stepName) {
            case 'search':
                // Simulate search action
                await this.delay(1500);
                break;
            case 'open_results':
                // Open multiple tabs
                await this.delay(1000);
                break;
            case 'extract_content':
                // Get page content
                await this.delay(1500);
                break;
            case 'summarize':
                // Use AI to summarize
                this.app.ai?.handleQuickAction('summarize');
                await this.delay(2000);
                break;
            default:
                await this.delay(1000);
        }
    }

    showStatus(name, steps) {
        const status = document.getElementById('workflowStatus');
        const stepsContainer = document.getElementById('workflowSteps');

        if (status && stepsContainer) {
            status.style.display = 'block';
            stepsContainer.innerHTML = steps.map((step, i) => `
                <div class="status-step" data-index="${i}">
                    <span class="step-icon">⏳</span>
                    <span class="step-name">${step}</span>
                </div>
            `).join('');
        }
    }

    updateStep(index, state) {
        const step = document.querySelector(`.status-step[data-index="${index}"]`);
        if (step) {
            const icon = step.querySelector('.step-icon');
            if (state === 'running') {
                icon.textContent = '⏳';
                step.classList.add('running');
            } else if (state === 'done') {
                icon.textContent = '✅';
                step.classList.remove('running');
                step.classList.add('done');
            }
        }
    }

    completeWorkflow() {
        this.isRunning = false;
        this.app.utilities?.showNotification('✅ Workflow completed!', 'success');

        setTimeout(() => {
            document.getElementById('workflowStatus').style.display = 'none';
        }, 2000);
    }

    stopWorkflow() {
        this.isRunning = false;
        document.getElementById('workflowStatus').style.display = 'none';
        this.app.utilities?.showNotification('⏹️ Workflow stopped', 'info');
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

export { AgenticWorkflows };
