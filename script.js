const LOCAL_STORAGE_KEY = "folderToKanbanPlannerState";
const STORAGE_VERSION = 2;
const SYSTEM_COLUMNS = [
    { id: "week-task", title: "Задача на неделю", system: true },
    { id: "day-task", title: "Задача на день", system: true },
    { id: "in-progress", title: "В работе", system: true },
    { id: "done", title: "Завершено", system: true },
    { id: "waiting", title: "Ожидаю", system: true }
];
const FIRST_COLUMN_ID = SYSTEM_COLUMNS[0].id;
const DEFAULT_TASK_PRIORITY = "medium";
const TASK_PRIORITIES = ["low", "medium", "high"];
const PRIORITY_LABELS = {
    low: "низкий",
    medium: "средний",
    high: "высокий"
};
const PROJECT_COLOR_PALETTE = [
    "#00a3e0",
    "#d96c2f",
    "#6b8f71",
    "#c7a84f",
    "#4fa3a1",
    "#b06fd3",
    "#c96b8e",
    "#7ea6e0"
];
const MAX_FOLDER_NAME_LENGTH = 100;
const MAX_TASK_TEXT_LENGTH = 500;
const MAX_TASK_TAGS = 10;
const MAX_TASK_TAG_LENGTH = 30;
const MAX_PROJECT_CODE_LENGTH = 4;

const AppState = createInitialState();
const SidebarUIState = {
    activeTaskFormFolderId: null,
    taskFormError: "",
    editingFolderId: null,
    folderEditError: "",
    editingTaskId: null,
    taskEditorError: "",
    taskEditorDraft: null
};
const BoardUIState = {
    draggedTaskId: null,
    activeCreateColumnId: null,
    createFormError: "",
    createFormDraft: null
};

function createInitialState() {
    return {
        version: STORAGE_VERSION,
        systemColumns: SYSTEM_COLUMNS.map(function (column) {
            return Object.assign({}, column);
        }),
        folders: [],
        tasks: []
    };
}

function notifyUser(message) {
    window.alert(message);
}

function resetAppState() {
    const initialState = createInitialState();

    Object.keys(AppState).forEach(function (key) {
        delete AppState[key];
    });

    Object.assign(AppState, initialState);
}

function saveToLocalStorage() {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(AppState));
}

function isValidState(candidateState) {
    return Boolean(
        candidateState &&
        typeof candidateState === "object" &&
        Array.isArray(candidateState.folders) &&
        Array.isArray(candidateState.tasks)
    );
}

function isValidFolderName(folderName) {
    return typeof folderName === "string" && folderName.trim().length > 0;
}

function sanitizeFolderName(folderName) {
    return String(folderName).trim().slice(0, MAX_FOLDER_NAME_LENGTH);
}

function isValidTaskText(taskText) {
    return typeof taskText === "string" && taskText.trim().length > 0;
}

function sanitizeTaskText(taskText) {
    return String(taskText).trim().slice(0, MAX_TASK_TEXT_LENGTH);
}

function normalizeTaskPriority(priority) {
    return TASK_PRIORITIES.indexOf(priority) >= 0 ? priority : DEFAULT_TASK_PRIORITY;
}

function getPriorityLabel(priority) {
    return PRIORITY_LABELS[normalizeTaskPriority(priority)] || PRIORITY_LABELS[DEFAULT_TASK_PRIORITY];
}

function sanitizeTag(tag) {
    return String(tag).trim().toLowerCase().slice(0, MAX_TASK_TAG_LENGTH);
}

function normalizeTags(tags) {
    if (!Array.isArray(tags)) {
        return [];
    }

    const uniqueTags = [];

    tags.forEach(function (tag) {
        const sanitizedTag = sanitizeTag(tag);

        if (!sanitizedTag || uniqueTags.indexOf(sanitizedTag) >= 0 || uniqueTags.length >= MAX_TASK_TAGS) {
            return;
        }

        uniqueTags.push(sanitizedTag);
    });

    return uniqueTags;
}

function areValidTags(tags) {
    if (!Array.isArray(tags) || tags.length > MAX_TASK_TAGS) {
        return false;
    }

    const uniqueTags = new Set();

    return tags.every(function (tag) {
        const isValidTag = typeof tag === "string" && tag.length > 0 && tag.length <= MAX_TASK_TAG_LENGTH && tag === tag.toLowerCase() && tag === tag.trim();

        if (!isValidTag || uniqueTags.has(tag)) {
            return false;
        }

        uniqueTags.add(tag);
        return true;
    });
}

function isValidHexColor(color) {
    return typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color);
}

function sanitizeProjectCode(code) {
    return String(code || "")
        .replace(/[^0-9A-Za-zА-Яа-яЁё]/g, "")
        .toUpperCase()
        .slice(0, MAX_PROJECT_CODE_LENGTH);
}

function hashString(value) {
    return String(value || "").split("").reduce(function (accumulator, character) {
        return ((accumulator << 5) - accumulator + character.charCodeAt(0)) >>> 0;
    }, 0);
}

function buildBaseProjectCode(name) {
    const cleanedName = sanitizeFolderName(name);
    const words = cleanedName.split(/\s+/).filter(Boolean);

    if (!words.length) {
        return "PRJ";
    }

    const initials = words.map(function (word) {
        return sanitizeProjectCode(word.charAt(0));
    }).join("");

    if (initials) {
        return initials.slice(0, MAX_PROJECT_CODE_LENGTH);
    }

    const fallback = sanitizeProjectCode(cleanedName);
    return fallback || "PRJ";
}

function ensureUniqueProjectCode(baseCode, usedCodes) {
    const normalizedBaseCode = sanitizeProjectCode(baseCode) || "PRJ";
    let candidateCode = normalizedBaseCode;
    let suffix = 2;

    while (usedCodes.has(candidateCode)) {
        const suffixString = String(suffix);
        candidateCode = normalizedBaseCode.slice(0, Math.max(1, MAX_PROJECT_CODE_LENGTH - suffixString.length)) + suffixString;
        suffix += 1;
    }

    usedCodes.add(candidateCode);
    return candidateCode;
}

function getProjectColorFromSeed(seed) {
    return PROJECT_COLOR_PALETTE[hashString(seed) % PROJECT_COLOR_PALETTE.length];
}

function generateFolderId() {
    return "folder-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

function generateTaskId() {
    return "task-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

function createBoardTaskDraft() {
    return {
        text: "",
        projectId: "",
        priority: DEFAULT_TASK_PRIORITY
    };
}

function createTaskEditorDraft(task) {
    return {
        text: task ? task.text : "",
        priority: normalizeTaskPriority(task ? task.priority : DEFAULT_TASK_PRIORITY),
        tags: task && Array.isArray(task.tags) ? task.tags.slice() : [],
        tagInput: ""
    };
}
function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function escapeHtmlWithLineBreaks(value) {
    return escapeHtml(value).replace(/\r?\n/g, "<br>");
}

function normalizeFolder(folder, usedCodes) {
    if (!folder || typeof folder !== "object" || typeof folder.id !== "string" || !isValidFolderName(folder.name)) {
        return null;
    }

    const normalizedName = sanitizeFolderName(folder.name);
    const codeSource = sanitizeProjectCode(folder.code) || buildBaseProjectCode(normalizedName);

    return {
        id: folder.id,
        name: normalizedName,
        code: ensureUniqueProjectCode(codeSource, usedCodes),
        color: isValidHexColor(folder.color) ? folder.color : getProjectColorFromSeed(folder.id || normalizedName),
        isExpanded: typeof folder.isExpanded === "boolean" ? folder.isExpanded : true
    };
}

function buildProjectFieldsFromFolder(folder) {
    if (!folder) {
        return {
            projectId: null,
            projectCode: "",
            projectNameSnapshot: "",
            projectColor: ""
        };
    }

    return {
        projectId: folder.id,
        projectCode: folder.code,
        projectNameSnapshot: folder.name,
        projectColor: folder.color
    };
}

function normalizeTaskProjectFields(task, folderMap) {
    if (task && typeof task.projectId === "string" && folderMap.has(task.projectId)) {
        return buildProjectFieldsFromFolder(folderMap.get(task.projectId));
    }

    if (task && typeof task.folderId === "string" && folderMap.has(task.folderId)) {
        return buildProjectFieldsFromFolder(folderMap.get(task.folderId));
    }

    return {
        projectId: typeof task.projectId === "string" && task.projectId ? task.projectId : null,
        projectCode: sanitizeProjectCode(task.projectCode),
        projectNameSnapshot: typeof task.projectNameSnapshot === "string" ? sanitizeFolderName(task.projectNameSnapshot) : "",
        projectColor: isValidHexColor(task.projectColor) ? task.projectColor : ""
    };
}

function normalizeLoadedTask(task, folderMap, columnIds) {
    if (!task || typeof task !== "object" || typeof task.id !== "string" || !isValidTaskText(task.text)) {
        return null;
    }

    const projectFields = normalizeTaskProjectFields(task, folderMap);
    const normalizedTask = {
        id: task.id,
        text: sanitizeTaskText(task.text),
        tags: normalizeTags(task.tags),
        priority: normalizeTaskPriority(task.priority),
        createdAt: typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString(),
        updatedAt: typeof task.updatedAt === "string" ? task.updatedAt : (typeof task.createdAt === "string" ? task.createdAt : new Date().toISOString()),
        projectId: projectFields.projectId,
        projectCode: projectFields.projectCode,
        projectNameSnapshot: projectFields.projectNameSnapshot,
        projectColor: projectFields.projectColor
    };

    if (task.locationType === "folder") {
        if (typeof task.folderId !== "string" || !folderMap.has(task.folderId)) {
            return null;
        }

        normalizedTask.locationType = "folder";
        normalizedTask.folderId = task.folderId;
        normalizedTask.columnId = null;
        return normalizedTask;
    }

    normalizedTask.locationType = "board";
    normalizedTask.folderId = null;
    normalizedTask.columnId = typeof task.columnId === "string" && columnIds.has(task.columnId) ? task.columnId : FIRST_COLUMN_ID;
    return normalizedTask;
}

function loadFromLocalStorage() {
    const rawState = localStorage.getItem(LOCAL_STORAGE_KEY);

    if (!rawState) {
        resetAppState();
        saveToLocalStorage();
        return AppState;
    }

    try {
        const parsedState = JSON.parse(rawState);

        if (!isValidState(parsedState)) {
            throw new Error("invalid planner state shape");
        }

        const usedCodes = new Set();
        const normalizedFolders = parsedState.folders.map(function (folder) {
            return normalizeFolder(folder, usedCodes);
        });

        if (normalizedFolders.some(function (folder) { return folder === null; })) {
            throw new Error("invalid folder structure");
        }

        const folderMap = new Map(normalizedFolders.map(function (folder) {
            return [folder.id, folder];
        }));
        const columnIds = new Set(SYSTEM_COLUMNS.map(function (column) {
            return column.id;
        }));
        const normalizedTasks = parsedState.tasks.map(function (task) {
            return normalizeLoadedTask(task, folderMap, columnIds);
        });

        if (normalizedTasks.some(function (task) { return task === null; })) {
            throw new Error("invalid task structure");
        }

        resetAppState();
        AppState.version = STORAGE_VERSION;
        AppState.folders = normalizedFolders;
        AppState.tasks = normalizedTasks;
        saveToLocalStorage();
        return AppState;
    } catch (error) {
        console.warn("planner state was reset after localStorage parse or validation failure", error);
        resetAppState();
        saveToLocalStorage();
        notifyUser("данные были повреждены и сброшены");
        return AppState;
    }
}

function runWithAutoSave(mutator) {
    if (typeof mutator !== "function") {
        throw new TypeError("runWithAutoSave expects a function");
    }

    mutator(AppState);
    saveToLocalStorage();
    return AppState;
}

function getElements() {
    return {
        folderList: document.getElementById("folder-list"),
        folderForm: document.getElementById("folder-form"),
        folderNameInput: document.getElementById("folder-name-input"),
        folderFormError: document.getElementById("folder-form-error"),
        showFolderFormButton: document.getElementById("show-folder-form-button"),
        cancelFolderFormButton: document.getElementById("cancel-folder-form-button"),
        mainBoard: document.getElementById("main-board")
    };
}

function getFolderById(folderId) {
    return AppState.folders.find(function (folder) {
        return folder.id === folderId;
    }) || null;
}

function getTaskById(taskId) {
    return AppState.tasks.find(function (task) {
        return task.id === taskId;
    }) || null;
}

function getTasksByFolderId(folderId) {
    return AppState.tasks.filter(function (task) {
        return task.locationType === "folder" && task.folderId === folderId;
    });
}

function getBoardTasksByColumnId(columnId) {
    return AppState.tasks.filter(function (task) {
        return task.locationType === "board" && task.columnId === columnId;
    });
}

function resolveTaskProjectMeta(task) {
    if (!task || !task.projectId) {
        return null;
    }

    const currentFolder = getFolderById(task.projectId);

    if (currentFolder) {
        return {
            id: currentFolder.id,
            code: currentFolder.code,
            name: currentFolder.name,
            color: currentFolder.color
        };
    }

    if (!task.projectCode && !task.projectNameSnapshot) {
        return null;
    }

    return {
        id: task.projectId,
        code: sanitizeProjectCode(task.projectCode) || "PRJ",
        name: task.projectNameSnapshot || "без проекта",
        color: isValidHexColor(task.projectColor) ? task.projectColor : getProjectColorFromSeed(task.projectId)
    };
}

function autoResizeTextarea(textarea) {
    if (!textarea) {
        return;
    }

    textarea.style.height = "auto";
    textarea.style.height = textarea.scrollHeight + "px";
}

function setFolderFormError(message) {
    const elements = getElements();

    if (elements.folderFormError) {
        elements.folderFormError.textContent = message;
    }
}

function clearFolderFormError() {
    setFolderFormError("");
}
function setFolderEditState(folderId, errorMessage) {
    SidebarUIState.editingFolderId = folderId;
    SidebarUIState.folderEditError = errorMessage || "";
}

function clearFolderEditState() {
    SidebarUIState.editingFolderId = null;
    SidebarUIState.folderEditError = "";
}

function setTaskFormState(folderId, errorMessage) {
    SidebarUIState.activeTaskFormFolderId = folderId;
    SidebarUIState.taskFormError = errorMessage || "";
}

function clearTaskFormState() {
    SidebarUIState.activeTaskFormFolderId = null;
    SidebarUIState.taskFormError = "";
}

function setTaskEditorState(taskId, draft, errorMessage) {
    SidebarUIState.editingTaskId = taskId;
    SidebarUIState.taskEditorDraft = draft;
    SidebarUIState.taskEditorError = errorMessage || "";
}

function clearTaskEditorState() {
    SidebarUIState.editingTaskId = null;
    SidebarUIState.taskEditorDraft = null;
    SidebarUIState.taskEditorError = "";
}

function setBoardCreateState(columnId, draft, errorMessage) {
    BoardUIState.activeCreateColumnId = columnId;
    BoardUIState.createFormDraft = draft;
    BoardUIState.createFormError = errorMessage || "";
}

function clearBoardCreateState() {
    BoardUIState.activeCreateColumnId = null;
    BoardUIState.createFormDraft = null;
    BoardUIState.createFormError = "";
}

function isTaskBeingEdited(taskId) {
    return SidebarUIState.editingTaskId === taskId && Boolean(SidebarUIState.taskEditorDraft);
}

function focusFolderRenameInput(folderId) {
    requestAnimationFrame(function () {
        const folderInput = document.querySelector('[data-folder-rename-input-folder-id="' + folderId + '"]');

        if (folderInput) {
            folderInput.focus();
            folderInput.select();
        }
    });
}

function focusTaskInput(folderId) {
    requestAnimationFrame(function () {
        const taskInput = document.querySelector('[data-task-input-folder-id="' + folderId + '"]');

        if (taskInput) {
            taskInput.focus();
        }
    });
}

function focusTaskEditorTextarea(taskId) {
    requestAnimationFrame(function () {
        const editorInput = document.querySelector('[data-task-editor-input-task-id="' + taskId + '"]');

        if (editorInput) {
            autoResizeTextarea(editorInput);
            editorInput.focus();
        }
    });
}

function focusTaskEditorTagInput(taskId) {
    requestAnimationFrame(function () {
        const tagInput = document.querySelector('[data-task-editor-tag-input-task-id="' + taskId + '"]');

        if (tagInput) {
            tagInput.focus();
        }
    });
}

function focusBoardCreateInput(columnId) {
    requestAnimationFrame(function () {
        const boardInput = document.querySelector('[data-board-task-input-column-id="' + columnId + '"]');

        if (boardInput) {
            autoResizeTextarea(boardInput);
            boardInput.focus();
        }
    });
}

function showFolderForm() {
    const elements = getElements();

    if (!elements.folderForm || !elements.folderNameInput) {
        return;
    }

    elements.folderForm.classList.remove("folder-form--hidden");
    clearFolderFormError();
    elements.folderNameInput.focus();
}

function hideFolderForm() {
    const elements = getElements();

    if (!elements.folderForm || !elements.folderNameInput) {
        return;
    }

    elements.folderForm.classList.add("folder-form--hidden");
    elements.folderNameInput.value = "";
    clearFolderFormError();
}

function startFolderRename(folderId) {
    if (!getFolderById(folderId)) {
        return;
    }

    setFolderEditState(folderId, "");
    renderSidebar();
    focusFolderRenameInput(folderId);
}

function cancelFolderRename(folderId) {
    if (!folderId || SidebarUIState.editingFolderId === folderId) {
        clearFolderEditState();
        renderSidebar();
    }
}

function saveFolderRename(folderId, folderName) {
    const folder = getFolderById(folderId);
    const sanitizedName = sanitizeFolderName(folderName);

    if (!folder) {
        return false;
    }

    if (!isValidFolderName(sanitizedName)) {
        setFolderEditState(folderId, "введите непустое название папки");
        renderSidebar();
        focusFolderRenameInput(folderId);
        return false;
    }

    const existingCodes = new Set(AppState.folders.filter(function (item) {
        return item.id !== folderId;
    }).map(function (item) {
        return item.code;
    }));
    const updatedCode = ensureUniqueProjectCode(buildBaseProjectCode(sanitizedName), existingCodes);

    runWithAutoSave(function (state) {
        state.folders = state.folders.map(function (item) {
            if (item.id !== folderId) {
                return item;
            }

            return Object.assign({}, item, {
                name: sanitizedName,
                code: updatedCode
            });
        });

        state.tasks = state.tasks.map(function (task) {
            if (task.projectId !== folderId) {
                return task;
            }

            return Object.assign({}, task, {
                projectCode: updatedCode,
                projectNameSnapshot: sanitizedName
            });
        });
    });

    clearFolderEditState();
    renderApp();
    return true;
}

function showTaskForm(folderId) {
    setTaskFormState(folderId, "");
    renderApp();
    focusTaskInput(folderId);
}

function hideTaskForm(folderId) {
    if (!folderId || SidebarUIState.activeTaskFormFolderId === folderId) {
        clearTaskFormState();
        renderApp();
    }
}

function showBoardTaskForm(columnId) {
    const columnExists = AppState.systemColumns.some(function (column) {
        return column.id === columnId;
    });

    if (!columnExists) {
        return;
    }

    setBoardCreateState(columnId, createBoardTaskDraft(), "");
    renderBoard();
    focusBoardCreateInput(columnId);
}

function hideBoardTaskForm(columnId) {
    if (!columnId || BoardUIState.activeCreateColumnId === columnId) {
        clearBoardCreateState();
        renderBoard();
    }
}

function startTaskEdit(taskId) {
    const task = getTaskById(taskId);

    if (!task) {
        return;
    }

    setTaskEditorState(taskId, createTaskEditorDraft(task), "");
    renderApp();
    focusTaskEditorTextarea(taskId);
}

function cancelTaskEdit(taskId) {
    if (!taskId || SidebarUIState.editingTaskId === taskId) {
        clearTaskEditorState();
        renderApp();
    }
}

function syncTaskEditorDraftFromForm(form) {
    const taskId = form.getAttribute("data-task-edit-form-task-id");

    if (!isTaskBeingEdited(taskId)) {
        return;
    }

    SidebarUIState.taskEditorDraft.text = form.elements.taskText.value.slice(0, MAX_TASK_TEXT_LENGTH);
    SidebarUIState.taskEditorDraft.priority = normalizeTaskPriority(form.elements.priority.value);
    SidebarUIState.taskEditorDraft.tagInput = form.elements.tagInput.value.slice(0, MAX_TASK_TAG_LENGTH);
}

function syncBoardCreateDraftFromForm(form) {
    if (!BoardUIState.createFormDraft) {
        return;
    }

    BoardUIState.createFormDraft.text = form.elements.taskText.value.slice(0, MAX_TASK_TEXT_LENGTH);
    BoardUIState.createFormDraft.projectId = form.elements.projectId.value;
    BoardUIState.createFormDraft.priority = normalizeTaskPriority(form.elements.priority.value);
}
function renderTaskTags(tags, withRemoveButtons) {
    if (!tags.length) {
        return withRemoveButtons ? '<p class="task-editor__empty-tags">теги не добавлены.</p>' : "";
    }

    return tags.map(function (tag) {
        const removeButton = withRemoveButtons
            ? '<button class="task-tag__remove" type="button" data-action="remove-task-tag" data-tag="' + escapeHtml(tag) + '" title="удалить тег" aria-label="удалить тег">&#10006;</button>'
            : "";

        return '<span class="task-tag">' + escapeHtml(tag) + removeButton + '</span>';
    }).join("");
}

function renderPriorityOptions(selectedPriority) {
    return TASK_PRIORITIES.map(function (priority) {
        const normalizedPriority = normalizeTaskPriority(priority);
        const isSelected = normalizeTaskPriority(selectedPriority) === normalizedPriority ? " selected" : "";

        return '<option value="' + escapeHtml(normalizedPriority) + '"' + isSelected + '>' + escapeHtml(getPriorityLabel(normalizedPriority)) + '</option>';
    }).join("");
}

function renderProjectOptions(selectedProjectId) {
    const options = ['<option value="">без проекта</option>'];

    AppState.folders.forEach(function (folder) {
        const isSelected = selectedProjectId === folder.id ? ' selected' : '';
        options.push('<option value="' + escapeHtml(folder.id) + '"' + isSelected + '>' + escapeHtml(folder.code + ' · ' + folder.name) + '</option>');
    });

    return options.join("");
}

function renderTaskEditor(task) {
    const priority = normalizeTaskPriority(task.priority);
    const draft = SidebarUIState.taskEditorDraft || createTaskEditorDraft(task);

    return [
        '<form class="task-editor task-card task-card--priority-' + escapeHtml(priority) + '" data-task-edit-form-task-id="' + escapeHtml(task.id) + '">',
        '    <label class="task-editor__label" for="task-editor-text-' + escapeHtml(task.id) + '">текст задачи</label>',
        '    <textarea class="task-editor__textarea" id="task-editor-text-' + escapeHtml(task.id) + '" name="taskText" maxlength="' + MAX_TASK_TEXT_LENGTH + '" data-task-editor-input-task-id="' + escapeHtml(task.id) + '">' + escapeHtml(draft.text) + '</textarea>',
        '    <label class="task-editor__label" for="task-editor-priority-' + escapeHtml(task.id) + '">срочность</label>',
        '    <select class="task-editor__select" id="task-editor-priority-' + escapeHtml(task.id) + '" name="priority">' + renderPriorityOptions(draft.priority) + '</select>',
        '    <label class="task-editor__label" for="task-editor-tag-' + escapeHtml(task.id) + '">теги</label>',
        '    <div class="task-editor__tag-controls">',
        '        <input class="task-editor__tag-input" id="task-editor-tag-' + escapeHtml(task.id) + '" name="tagInput" maxlength="' + MAX_TASK_TAG_LENGTH + '" data-task-editor-tag-input-task-id="' + escapeHtml(task.id) + '" value="' + escapeHtml(draft.tagInput) + '" placeholder="добавить тег">',
        '        <button class="task-editor__button task-editor__button--tag" type="button" data-action="add-task-tag">добавить</button>',
        '    </div>',
        '    <div class="task-editor__tags">' + renderTaskTags(draft.tags, true) + '</div>',
        '    <div class="task-editor__actions">',
        '        <button class="task-editor__button task-editor__button--primary" type="submit">сохранить</button>',
        '        <button class="task-editor__button" type="button" data-action="cancel-task-edit">отмена</button>',
        '    </div>',
        '    <p class="task-editor__error">' + escapeHtml(SidebarUIState.taskEditorError) + '</p>',
        '</form>'
    ].join("");
}

function renderProjectBadge(task) {
    const meta = resolveTaskProjectMeta(task);

    if (!meta) {
        return "";
    }

    return [
        '<span class="task-project-badge" title="проект: ' + escapeHtml(meta.name) + '">',
        '    <span class="task-project-badge__swatch" style="background-color: ' + escapeHtml(meta.color) + ';"></span>',
        '    <span class="task-project-badge__code">' + escapeHtml(meta.code) + '</span>',
        '</span>'
    ].join("");
}

function renderTaskActionButtons(task) {
    const buttons = [];

    if (task.locationType === "folder") {
        buttons.push('<button class="task-card__action-button" type="button" data-action="move-task-to-board">на доску</button>');
    }

    return buttons.join("");
}

function renderPriorityBadge(priority) {
    const normalizedPriority = normalizeTaskPriority(priority);

    return '<span class="task-priority-badge task-priority-badge--' + escapeHtml(normalizedPriority) + '">' + escapeHtml(getPriorityLabel(normalizedPriority)) + '</span>';
}

function renderTaskCard(task, options) {
    const priority = normalizeTaskPriority(task.priority);
    const tagsMarkup = renderTaskTags(task.tags, false);
    const projectBadgeMarkup = renderProjectBadge(task);
    const priorityBadgeMarkup = renderPriorityBadge(priority);
    const actionsMarkup = renderTaskActionButtons(task);
    const isBoardTask = Boolean(options && options.board);
    const draggableAttribute = isBoardTask ? ' draggable="true"' : "";
    const boardClass = isBoardTask ? ' board-task-card' : '';

    if (isTaskBeingEdited(task.id)) {
        return renderTaskEditor(task);
    }

    return [
        '<article class="task-card task-card--priority-' + escapeHtml(priority) + boardClass + '" data-task-id="' + escapeHtml(task.id) + '"' + draggableAttribute + '>',
        '    <div class="task-card__title-row">',
        '        <button class="task-card__text-button" type="button" data-action="edit-task" title="открыть задачу">' + escapeHtmlWithLineBreaks(task.text) + '</button>',
        '        <button class="task-card__delete-button" type="button" data-action="delete-task" title="удалить задачу" aria-label="удалить задачу">&#10006;</button>',
        '    </div>',
        '    <div class="task-card__meta-row">',
        '        <div class="task-card__meta-badges">' + projectBadgeMarkup + priorityBadgeMarkup + '</div>',
        '        <div class="task-card__actions">' + actionsMarkup + '</div>',
        '    </div>',
        tagsMarkup ? '    <div class="task-card__tags">' + tagsMarkup + '</div>' : "",
        '</article>'
    ].join("");
}

function renderTaskList(folderId) {
    const tasks = getTasksByFolderId(folderId);

    if (tasks.length === 0) {
        return '<p class="task-list__empty">задач нет</p>';
    }

    return tasks.map(function (task) {
        return renderTaskCard(task, { board: false });
    }).join("");
}

function renderTaskForm(folder) {
    const isVisible = SidebarUIState.activeTaskFormFolderId === folder.id;
    const hiddenClass = isVisible ? "" : " folder-task-form--hidden";
    const errorMessage = isVisible ? SidebarUIState.taskFormError : "";

    return [
        '<form class="folder-task-form' + hiddenClass + '" data-task-form-folder-id="' + escapeHtml(folder.id) + '">',
        '    <label class="folder-task-form__label" for="task-input-' + escapeHtml(folder.id) + '">новая задача</label>',
        '    <textarea class="folder-task-form__input" id="task-input-' + escapeHtml(folder.id) + '" name="taskText" maxlength="' + MAX_TASK_TEXT_LENGTH + '" data-task-input-folder-id="' + escapeHtml(folder.id) + '" placeholder="введите текст задачи"></textarea>',
        '    <div class="folder-task-form__actions">',
        '        <button class="folder-task-form__button folder-task-form__button--primary" type="submit">сохранить</button>',
        '        <button class="folder-task-form__button" type="button" data-action="cancel-task-form">отмена</button>',
        '    </div>',
        '    <p class="folder-task-form__error">' + escapeHtml(errorMessage) + '</p>',
        '</form>'
    ].join("");
}

function renderFolderNameArea(folder) {
    if (SidebarUIState.editingFolderId !== folder.id) {
        return '<span class="folder-item__name">' + escapeHtml(folder.name) + '</span><span class="folder-item__project-code">' + escapeHtml(folder.code) + '</span>';
    }

    return [
        '<form class="folder-item__rename-form" data-folder-rename-form-folder-id="' + escapeHtml(folder.id) + '">',
        '    <input class="folder-item__rename-input" type="text" name="folderName" maxlength="' + MAX_FOLDER_NAME_LENGTH + '" value="' + escapeHtml(folder.name) + '" data-folder-rename-input-folder-id="' + escapeHtml(folder.id) + '">',
        '    <div class="folder-item__rename-actions">',
        '        <button class="folder-item__rename-button folder-item__rename-button--primary" type="submit">сохранить</button>',
        '        <button class="folder-item__rename-button" type="button" data-action="cancel-folder-rename">отмена</button>',
        '    </div>',
        '    <p class="folder-item__rename-error">' + escapeHtml(SidebarUIState.folderEditError) + '</p>',
        '</form>'
    ].join("");
}

function renderSidebar() {
    const elements = getElements();

    if (!elements.folderList) {
        return;
    }

    if (AppState.folders.length === 0) {
        elements.folderList.innerHTML = '<p class="folder-list__empty">папок нет</p>';
        return;
    }

    elements.folderList.innerHTML = AppState.folders.map(function (folder) {
        const toggleLabel = folder.isExpanded ? "&#9660;" : "&#9658;";
        const toggleTitle = folder.isExpanded ? "свернуть папку" : "раскрыть папку";
        const bodyHiddenAttribute = folder.isExpanded ? "" : " hidden";
        const taskCount = getTasksByFolderId(folder.id).length;

        return [
            '<article class="folder-item" data-folder-id="' + escapeHtml(folder.id) + '">',
            '    <div class="folder-item__header">',
            '        <div class="folder-item__name-area">' + renderFolderNameArea(folder) + '</div>',
            '        <div class="folder-item__controls">',
            '            <button class="folder-item__action" type="button" data-action="toggle" title="' + toggleTitle + '" aria-label="' + toggleTitle + '">' + toggleLabel + '</button>',
            '            <button class="folder-item__action" type="button" data-action="start-folder-rename" title="изменить название папки" aria-label="изменить название папки">&#9998;</button>',
            '            <button class="folder-item__action" type="button" data-action="delete" title="удалить папку" aria-label="удалить папку">&#10006;</button>',
            '        </div>',
            '    </div>',
            '    <div class="folder-item__body"' + bodyHiddenAttribute + '>',
            '        <div class="folder-item__toolbar">',
            '            <span class="folder-item__backlog-title">backlog</span>',
            '            <button class="folder-item__toolbar-button" type="button" data-action="show-task-form">добавить задачу</button>',
            '        </div>',
            '        <p class="folder-item__meta">задач в папке: ' + taskCount + '</p>',
            renderTaskForm(folder),
            '        <div class="task-list">',
            renderTaskList(folder.id),
            '        </div>',
            '    </div>',
            '</article>'
        ].join("");
    }).join("");
}
function renderBoardCreateForm(columnId) {
    if (BoardUIState.activeCreateColumnId !== columnId || !BoardUIState.createFormDraft) {
        return "";
    }

    const draft = BoardUIState.createFormDraft;

    return [
        '<form class="board-task-form" data-board-task-form-column-id="' + escapeHtml(columnId) + '">',
        '    <label class="board-task-form__label" for="board-task-input-' + escapeHtml(columnId) + '">новая задача</label>',
        '    <textarea class="board-task-form__input" id="board-task-input-' + escapeHtml(columnId) + '" name="taskText" maxlength="' + MAX_TASK_TEXT_LENGTH + '" data-board-task-input-column-id="' + escapeHtml(columnId) + '" placeholder="введите текст задачи">' + escapeHtml(draft.text) + '</textarea>',
        '    <label class="board-task-form__label" for="board-task-project-' + escapeHtml(columnId) + '">проект</label>',
        '    <select class="board-task-form__select" id="board-task-project-' + escapeHtml(columnId) + '" name="projectId">' + renderProjectOptions(draft.projectId) + '</select>',
        '    <label class="board-task-form__label" for="board-task-priority-' + escapeHtml(columnId) + '">срочность</label>',
        '    <select class="board-task-form__select" id="board-task-priority-' + escapeHtml(columnId) + '" name="priority">' + renderPriorityOptions(draft.priority) + '</select>',
        '    <div class="board-task-form__actions">',
        '        <button class="board-task-form__button board-task-form__button--primary" type="submit">сохранить</button>',
        '        <button class="board-task-form__button" type="button" data-action="cancel-board-task-form">отмена</button>',
        '    </div>',
        '    <p class="board-task-form__error">' + escapeHtml(BoardUIState.createFormError) + '</p>',
        '</form>'
    ].join("");
}

function renderBoard() {
    const elements = getElements();

    if (!elements.mainBoard) {
        return;
    }

    elements.mainBoard.innerHTML = AppState.systemColumns.map(function (column) {
        const boardTasks = getBoardTasksByColumnId(column.id);
        const createFormMarkup = renderBoardCreateForm(column.id);
        const tasksMarkup = boardTasks.length > 0
            ? '<div class="board-column__tasks">' + boardTasks.map(function (task) { return renderTaskCard(task, { board: true }); }).join("") + '</div>'
            : '<p class="board-column__empty">задач нет</p>';

        return [
            '<section class="board-column" data-column-id="' + escapeHtml(column.id) + '">',
            '    <div class="board-column__header">',
            '        <h2 class="board-column__title">' + escapeHtml(column.title) + '</h2>',
            '        <button class="board-column__add-button" type="button" data-action="create-board-task">+</button>',
            '    </div>',
            createFormMarkup,
            tasksMarkup,
            '</section>'
        ].join("");
    }).join("");
}

function renderApp() {
    renderSidebar();
    renderBoard();
}

function addFolder(folderName) {
    const sanitizedName = sanitizeFolderName(folderName);

    if (!isValidFolderName(sanitizedName)) {
        setFolderFormError("введите непустое название папки");
        return false;
    }

    const existingCodes = new Set(AppState.folders.map(function (folder) {
        return folder.code;
    }));
    const folderId = generateFolderId();

    runWithAutoSave(function (state) {
        state.folders.push({
            id: folderId,
            name: sanitizedName,
            code: ensureUniqueProjectCode(buildBaseProjectCode(sanitizedName), existingCodes),
            color: getProjectColorFromSeed(folderId),
            isExpanded: true
        });
    });

    clearFolderEditState();
    hideFolderForm();
    renderApp();
    return true;
}

function addTaskToFolder(folderId, taskText) {
    const folder = getFolderById(folderId);
    const sanitizedText = sanitizeTaskText(taskText);

    if (!folder) {
        return false;
    }

    if (!isValidTaskText(sanitizedText)) {
        setTaskFormState(folderId, "введите непустой текст задачи");
        renderApp();
        focusTaskInput(folderId);
        return false;
    }

    runWithAutoSave(function (state) {
        const timestamp = new Date().toISOString();

        state.tasks.push(Object.assign({
            id: generateTaskId(),
            text: sanitizedText,
            folderId: folderId,
            locationType: "folder",
            columnId: null,
            tags: [],
            priority: DEFAULT_TASK_PRIORITY,
            createdAt: timestamp,
            updatedAt: timestamp
        }, buildProjectFieldsFromFolder(folder)));
    });

    clearTaskFormState();
    renderApp();
    return true;
}

function buildProjectFieldsFromProjectSelection(projectId) {
    if (!projectId) {
        return {
            projectId: null,
            projectCode: "",
            projectNameSnapshot: "",
            projectColor: ""
        };
    }

    return buildProjectFieldsFromFolder(getFolderById(projectId));
}

function addTaskToBoard(columnId, taskText, projectId, priority) {
    const sanitizedText = sanitizeTaskText(taskText);
    const columnExists = AppState.systemColumns.some(function (column) {
        return column.id === columnId;
    });
    const normalizedPriority = normalizeTaskPriority(priority);
    const projectFields = buildProjectFieldsFromProjectSelection(projectId);

    if (!columnExists) {
        return false;
    }

    if (!isValidTaskText(sanitizedText)) {
        setBoardCreateState(columnId, Object.assign({}, BoardUIState.createFormDraft || createBoardTaskDraft(), {
            text: taskText,
            projectId: projectId || "",
            priority: normalizedPriority
        }), "введите непустой текст задачи");
        renderBoard();
        focusBoardCreateInput(columnId);
        return false;
    }

    runWithAutoSave(function (state) {
        const timestamp = new Date().toISOString();

        state.tasks.push(Object.assign({
            id: generateTaskId(),
            text: sanitizedText,
            folderId: null,
            locationType: "board",
            columnId: columnId,
            tags: [],
            priority: normalizedPriority,
            createdAt: timestamp,
            updatedAt: timestamp
        }, projectFields));
    });

    clearBoardCreateState();
    renderApp();
    return true;
}
function addTagToEditor(form) {
    const taskId = form.getAttribute("data-task-edit-form-task-id");

    if (!isTaskBeingEdited(taskId)) {
        return;
    }

    syncTaskEditorDraftFromForm(form);
    const sanitizedTag = sanitizeTag(SidebarUIState.taskEditorDraft.tagInput);

    if (!sanitizedTag) {
        SidebarUIState.taskEditorError = "введите непустой тег";
        SidebarUIState.taskEditorDraft.tagInput = "";
        renderApp();
        focusTaskEditorTagInput(taskId);
        return;
    }

    if (SidebarUIState.taskEditorDraft.tags.indexOf(sanitizedTag) >= 0) {
        SidebarUIState.taskEditorError = "тег уже добавлен";
        SidebarUIState.taskEditorDraft.tagInput = "";
        renderApp();
        focusTaskEditorTagInput(taskId);
        return;
    }

    if (SidebarUIState.taskEditorDraft.tags.length >= MAX_TASK_TAGS) {
        SidebarUIState.taskEditorError = "можно добавить не более 10 тегов";
        SidebarUIState.taskEditorDraft.tagInput = "";
        renderApp();
        focusTaskEditorTagInput(taskId);
        return;
    }

    SidebarUIState.taskEditorDraft.tags.push(sanitizedTag);
    SidebarUIState.taskEditorDraft.tagInput = "";
    SidebarUIState.taskEditorError = "";
    renderApp();
    focusTaskEditorTagInput(taskId);
}

function removeTagFromEditor(form, tagToRemove) {
    const taskId = form.getAttribute("data-task-edit-form-task-id");

    if (!isTaskBeingEdited(taskId)) {
        return;
    }

    syncTaskEditorDraftFromForm(form);
    SidebarUIState.taskEditorDraft.tags = SidebarUIState.taskEditorDraft.tags.filter(function (tag) {
        return tag !== tagToRemove;
    });
    SidebarUIState.taskEditorError = "";
    renderApp();
    focusTaskEditorTagInput(taskId);
}

function saveTaskEditor(form) {
    const taskId = form.getAttribute("data-task-edit-form-task-id");

    if (!getTaskById(taskId) || !isTaskBeingEdited(taskId)) {
        return false;
    }

    syncTaskEditorDraftFromForm(form);
    const sanitizedText = sanitizeTaskText(SidebarUIState.taskEditorDraft.text);
    const normalizedPriority = normalizeTaskPriority(SidebarUIState.taskEditorDraft.priority);
    const normalizedTags = normalizeTags(SidebarUIState.taskEditorDraft.tags);

    if (!isValidTaskText(sanitizedText)) {
        SidebarUIState.taskEditorError = "введите непустой текст задачи";
        renderApp();
        focusTaskEditorTextarea(taskId);
        return false;
    }

    if (!areValidTags(normalizedTags)) {
        SidebarUIState.taskEditorError = "проверьте теги: уникальные, до 10 штук, по 30 символов";
        renderApp();
        focusTaskEditorTagInput(taskId);
        return false;
    }

    runWithAutoSave(function (state) {
        const taskToUpdate = state.tasks.find(function (item) {
            return item.id === taskId;
        });

        if (!taskToUpdate) {
            return;
        }

        taskToUpdate.text = sanitizedText;
        taskToUpdate.tags = normalizedTags;
        taskToUpdate.priority = normalizedPriority;
        taskToUpdate.updatedAt = new Date().toISOString();
    });

    clearTaskEditorState();
    renderApp();
    return true;
}

function moveBoardTaskToColumn(taskId, columnId) {
    const task = getTaskById(taskId);
    const columnExists = AppState.systemColumns.some(function (column) {
        return column.id === columnId;
    });

    if (!task || task.locationType !== "board" || !columnExists || task.columnId === columnId) {
        return false;
    }

    runWithAutoSave(function (state) {
        const taskToMove = state.tasks.find(function (item) {
            return item.id === taskId;
        });

        if (taskToMove) {
            taskToMove.columnId = columnId;
            taskToMove.updatedAt = new Date().toISOString();
        }
    });

    renderBoard();
    return true;
}

function moveTaskToBoard(taskId) {
    const task = getTaskById(taskId);

    if (!task || task.locationType !== "folder") {
        return false;
    }

    runWithAutoSave(function (state) {
        const taskToMove = state.tasks.find(function (item) {
            return item.id === taskId;
        });

        if (taskToMove) {
            taskToMove.locationType = "board";
            taskToMove.folderId = null;
            taskToMove.columnId = FIRST_COLUMN_ID;
            taskToMove.updatedAt = new Date().toISOString();
        }
    });

    if (SidebarUIState.editingTaskId === taskId) {
        clearTaskEditorState();
    }

    renderApp();
    return true;
}

function deleteTask(taskId) {
    const task = getTaskById(taskId);

    if (!task || !window.confirm("удалить задачу?")) {
        return false;
    }

    runWithAutoSave(function (state) {
        state.tasks = state.tasks.filter(function (item) {
            return item.id !== taskId;
        });
    });

    if (SidebarUIState.editingTaskId === taskId) {
        clearTaskEditorState();
    }

    if (BoardUIState.draggedTaskId === taskId) {
        BoardUIState.draggedTaskId = null;
    }

    renderApp();
    return true;
}

function toggleFolderExpansion(folderId) {
    const currentFolder = getFolderById(folderId);

    if (!currentFolder) {
        return;
    }

    runWithAutoSave(function (state) {
        state.folders = state.folders.map(function (folder) {
            return folder.id === folderId ? Object.assign({}, folder, { isExpanded: !folder.isExpanded }) : folder;
        });
    });

    if (currentFolder.isExpanded && SidebarUIState.activeTaskFormFolderId === folderId) {
        clearTaskFormState();
    }

    if (SidebarUIState.editingFolderId === folderId) {
        clearFolderEditState();
    }

    if (currentFolder.isExpanded && SidebarUIState.editingTaskId) {
        const editedTask = getTaskById(SidebarUIState.editingTaskId);

        if (editedTask && editedTask.folderId === folderId) {
            clearTaskEditorState();
        }
    }

    renderApp();
}

function deleteFolder(folderId) {
    const folder = getFolderById(folderId);

    if (!folder || !window.confirm('удалить папку "' + folder.name + '"?')) {
        return;
    }

    runWithAutoSave(function (state) {
        state.folders = state.folders.filter(function (item) {
            return item.id !== folderId;
        });
        state.tasks = state.tasks.filter(function (task) {
            return task.folderId !== folderId && task.projectId !== folderId;
        });
    });

    if (SidebarUIState.activeTaskFormFolderId === folderId) {
        clearTaskFormState();
    }

    if (SidebarUIState.editingFolderId === folderId) {
        clearFolderEditState();
    }

    if (SidebarUIState.editingTaskId) {
        const editedTask = getTaskById(SidebarUIState.editingTaskId);

        if (!editedTask || editedTask.folderId === folderId) {
            clearTaskEditorState();
        }
    }

    renderApp();
}

function handleFolderFormSubmit(event) {
    event.preventDefault();
    addFolder(event.currentTarget.folderName.value);
}

function handleCollectionSubmit(event) {
    const folderRenameForm = event.target.closest("[data-folder-rename-form-folder-id]");

    if (folderRenameForm) {
        event.preventDefault();
        saveFolderRename(folderRenameForm.getAttribute("data-folder-rename-form-folder-id"), folderRenameForm.elements.folderName.value);
        return;
    }

    const boardTaskForm = event.target.closest("[data-board-task-form-column-id]");

    if (boardTaskForm) {
        event.preventDefault();
        syncBoardCreateDraftFromForm(boardTaskForm);
        addTaskToBoard(
            boardTaskForm.getAttribute("data-board-task-form-column-id"),
            boardTaskForm.elements.taskText.value,
            boardTaskForm.elements.projectId.value,
            boardTaskForm.elements.priority.value
        );
        return;
    }

    const taskForm = event.target.closest("[data-task-form-folder-id]");

    if (taskForm) {
        event.preventDefault();
        addTaskToFolder(taskForm.getAttribute("data-task-form-folder-id"), taskForm.elements.taskText.value);
        return;
    }

    const editForm = event.target.closest("[data-task-edit-form-task-id]");

    if (editForm) {
        event.preventDefault();
        saveTaskEditor(editForm);
    }
}
function handleSharedInput(event) {
    const folderRenameInput = event.target.closest("[data-folder-rename-input-folder-id]");

    if (folderRenameInput) {
        SidebarUIState.folderEditError = "";
        return;
    }

    const boardForm = event.target.closest("[data-board-task-form-column-id]");

    if (boardForm) {
        syncBoardCreateDraftFromForm(boardForm);
        if (event.target.matches("[data-board-task-input-column-id]")) {
            autoResizeTextarea(event.target);
        }
        BoardUIState.createFormError = "";
        return;
    }

    const editForm = event.target.closest("[data-task-edit-form-task-id]");

    if (!editForm) {
        return;
    }

    syncTaskEditorDraftFromForm(editForm);

    if (event.target.matches("[data-task-editor-input-task-id]")) {
        autoResizeTextarea(event.target);
    }

    SidebarUIState.taskEditorError = "";
}

function handleTaskActionClick(actionButton) {
    const taskAction = actionButton.getAttribute("data-action");
    const taskCard = actionButton.closest("[data-task-id]");
    const taskEditorForm = actionButton.closest("[data-task-edit-form-task-id]");

    if (taskEditorForm && taskAction === "add-task-tag") {
        addTagToEditor(taskEditorForm);
        return true;
    }

    if (taskEditorForm && taskAction === "remove-task-tag") {
        removeTagFromEditor(taskEditorForm, actionButton.getAttribute("data-tag"));
        return true;
    }

    if (taskEditorForm && taskAction === "cancel-task-edit") {
        cancelTaskEdit(taskEditorForm.getAttribute("data-task-edit-form-task-id"));
        return true;
    }

    if (!taskCard) {
        return false;
    }

    const taskId = taskCard.getAttribute("data-task-id");

    if (taskAction === "edit-task") {
        startTaskEdit(taskId);
        return true;
    }

    if (taskAction === "move-task-to-board") {
        moveTaskToBoard(taskId);
        return true;
    }

    if (taskAction === "delete-task") {
        deleteTask(taskId);
        return true;
    }

    return false;
}

function handleFolderListClick(event) {
    const actionButton = event.target.closest("[data-action]");

    if (!actionButton) {
        return;
    }

    if (handleTaskActionClick(actionButton)) {
        return;
    }

    const folderItem = actionButton.closest("[data-folder-id]");

    if (!folderItem) {
        return;
    }

    const folderId = folderItem.getAttribute("data-folder-id");
    const action = actionButton.getAttribute("data-action");

    if (action === "toggle") {
        toggleFolderExpansion(folderId);
        return;
    }

    if (action === "start-folder-rename") {
        startFolderRename(folderId);
        return;
    }

    if (action === "cancel-folder-rename") {
        cancelFolderRename(folderId);
        return;
    }

    if (action === "delete") {
        deleteFolder(folderId);
        return;
    }

    if (action === "show-task-form") {
        showTaskForm(folderId);
        return;
    }

    if (action === "cancel-task-form") {
        hideTaskForm(folderId);
    }
}

function clearBoardColumnHighlight() {
    const elements = getElements();

    if (!elements.mainBoard) {
        return;
    }

    elements.mainBoard.querySelectorAll(".board-column--drag-over").forEach(function (column) {
        column.classList.remove("board-column--drag-over");
    });
}

function handleBoardClick(event) {
    const actionButton = event.target.closest("[data-action]");

    if (!actionButton) {
        return;
    }

    if (handleTaskActionClick(actionButton)) {
        return;
    }

    const action = actionButton.getAttribute("data-action");
    const column = actionButton.closest("[data-column-id]");

    if (action === "create-board-task" && column) {
        showBoardTaskForm(column.getAttribute("data-column-id"));
        return;
    }

    if (action === "cancel-board-task-form" && column) {
        hideBoardTaskForm(column.getAttribute("data-column-id"));
    }
}

function handleBoardDragStart(event) {
    const taskCard = event.target.closest("[data-task-id][draggable='true']");

    if (!taskCard) {
        return;
    }

    BoardUIState.draggedTaskId = taskCard.getAttribute("data-task-id");

    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", BoardUIState.draggedTaskId);
    }
}

function handleBoardDragOver(event) {
    if (!BoardUIState.draggedTaskId) {
        return;
    }

    const column = event.target.closest("[data-column-id]");

    if (!column) {
        clearBoardColumnHighlight();
        return;
    }

    event.preventDefault();

    if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
    }

    clearBoardColumnHighlight();
    column.classList.add("board-column--drag-over");
}

function handleBoardDrop(event) {
    if (!BoardUIState.draggedTaskId) {
        return;
    }

    const column = event.target.closest("[data-column-id]");
    const draggedTaskId = event.dataTransfer ? (event.dataTransfer.getData("text/plain") || BoardUIState.draggedTaskId) : BoardUIState.draggedTaskId;

    clearBoardColumnHighlight();
    BoardUIState.draggedTaskId = null;

    if (!column) {
        return;
    }

    event.preventDefault();
    moveBoardTaskToColumn(draggedTaskId, column.getAttribute("data-column-id"));
}

function handleBoardDragEnd() {
    BoardUIState.draggedTaskId = null;
    clearBoardColumnHighlight();
}

function bindSidebarEvents() {
    const elements = getElements();

    if (!elements.showFolderFormButton || !elements.cancelFolderFormButton || !elements.folderForm || !elements.folderList) {
        return;
    }

    elements.showFolderFormButton.addEventListener("click", showFolderForm);
    elements.cancelFolderFormButton.addEventListener("click", hideFolderForm);
    elements.folderForm.addEventListener("submit", handleFolderFormSubmit);
    elements.folderList.addEventListener("click", handleFolderListClick);
    elements.folderList.addEventListener("submit", handleCollectionSubmit);
    elements.folderList.addEventListener("input", handleSharedInput);
    elements.folderList.addEventListener("change", handleSharedInput);
}

function bindBoardEvents() {
    const elements = getElements();

    if (!elements.mainBoard) {
        return;
    }

    elements.mainBoard.addEventListener("click", handleBoardClick);
    elements.mainBoard.addEventListener("submit", handleCollectionSubmit);
    elements.mainBoard.addEventListener("input", handleSharedInput);
    elements.mainBoard.addEventListener("change", handleSharedInput);
    elements.mainBoard.addEventListener("dragstart", handleBoardDragStart);
    elements.mainBoard.addEventListener("dragover", handleBoardDragOver);
    elements.mainBoard.addEventListener("drop", handleBoardDrop);
    elements.mainBoard.addEventListener("dragend", handleBoardDragEnd);
}

function initializeApp() {
    loadFromLocalStorage();
    bindSidebarEvents();
    bindBoardEvents();
    renderApp();
}

window.AppState = AppState;
window.saveToLocalStorage = saveToLocalStorage;
window.loadFromLocalStorage = loadFromLocalStorage;
window.runWithAutoSave = runWithAutoSave;
window.initializeFolderToKanbanPlanner = initializeApp;

document.addEventListener("DOMContentLoaded", initializeApp);


