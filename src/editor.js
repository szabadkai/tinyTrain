const CURRENT_KEY = "tinyTrain.engineDesign";
const LIBRARY_KEY = "tinyTrain.engineLibrary";

const PARTS = [
    {
        id: "boiler",
        label: "Boiler",
        color: "bodyColor",
        ranges: ["boilerScale"],
    },
    {
        id: "cab",
        label: "Cab",
        color: "cabColor",
        ranges: ["cabScale"],
    },
    {
        id: "stack",
        label: "Stack",
        color: "roofColor",
        ranges: ["chimneyScale"],
    },
    {
        id: "wheels",
        label: "Wheels",
        color: "wheelColor",
        ranges: ["wheelScale"],
    },
    {
        id: "trim",
        label: "Trim",
        color: "trimColor",
        extraColors: ["brassColor"],
        toggles: ["showBell"],
    },
    {
        id: "face",
        label: "Face",
        toggles: ["showFace"],
    },
];

const COSMETIC_PARTS = [
    { id: "stackPipe", label: "Stack pipe", color: "roofColor" },
    { id: "stackLip", label: "Stack lip", color: "roofColor" },
    { id: "dome", label: "Dome", color: "brassColor" },
    { id: "bell", label: "Bell", color: "brassColor", toggles: ["showBell"] },
    { id: "headlamp", label: "Headlamp", color: "brassColor" },
    { id: "boilerBands", label: "Boiler bands", color: "trimColor" },
    { id: "frontBuffers", label: "Front buffers", color: "trimColor" },
    { id: "frontCoupler", label: "Front coupler", color: "trimColor" },
];

const RANGE_META = {
    boilerScale: { label: "Length", min: 0.78, max: 1.28, step: 0.01 },
    cabScale: { label: "Cab size", min: 0.78, max: 1.28, step: 0.01 },
    chimneyScale: { label: "Height", min: 0.7, max: 1.45, step: 0.01 },
    wheelScale: { label: "Diameter", min: 0.82, max: 1.25, step: 0.01 },
};

const COLOR_META = {
    bodyColor: "Boiler paint",
    cabColor: "Cab paint",
    roofColor: "Stack paint",
    trimColor: "Trim paint",
    wheelColor: "Wheel paint",
    brassColor: "Brass",
};

const TOGGLE_META = {
    showBell: "Bell",
    showFace: "Friendly face",
};

const TRANSFORM_GROUPS = [
    {
        title: "Move",
        suffixes: ["MoveX", "MoveY", "MoveZ"],
        labels: ["X", "Y", "Z"],
        min: -0.8,
        max: 0.8,
        step: 0.02,
        format: (value) => Number(value).toFixed(2),
    },
    {
        title: "Scale",
        suffixes: ["ScaleX", "ScaleY", "ScaleZ"],
        labels: ["X", "Y", "Z"],
        min: 0.35,
        max: 1.8,
        step: 0.01,
        format: (value) => `${Math.round(Number(value) * 100)}%`,
    },
    {
        title: "Rotate",
        suffixes: ["RotateX", "RotateY", "RotateZ"],
        labels: ["X", "Y", "Z"],
        min: -180,
        max: 180,
        step: 1,
        format: (value) => `${Math.round(Number(value))}deg`,
    },
];

const PALETTES = [
    ["#19a8bd", "#f56152", "#2e8057", "#fa8c2e", "#382947", "#faba33"],
    ["#1769aa", "#e94444", "#202833", "#ffd84d", "#1b1d24", "#f4b942"],
    ["#238b45", "#f4d35e", "#1f4f66", "#ee6c4d", "#232323", "#f2c14e"],
    ["#8d4f2f", "#2d6cdf", "#263238", "#f7a072", "#24243a", "#e6b85c"],
    ["#d94f70", "#3d8f76", "#36558f", "#f2a65a", "#292b2f", "#ffe066"],
];

export function initTrainEditor(train, options = {}) {
    const root = document.getElementById("train-editor");
    if (!root) return;

    const defaults = train.getDesignDefaults();
    let design = { ...defaults, ...loadJson(CURRENT_KEY, {}) };
    let library = loadJson(LIBRARY_KEY, []);
    let selectedPartId = "boiler";
    let builderOpen = false;

    root.innerHTML = "";

    const shell = document.createElement("div");
    shell.className = "builder-shell";

    const header = createHeader(toggleBuilder);
    const workbench = document.createElement("div");
    workbench.className = "builder-workbench";

    const partRail = document.createElement("div");
    partRail.className = "part-rail";

    const inspector = document.createElement("div");
    inspector.className = "part-inspector";

    const libraryPanel = document.createElement("div");
    libraryPanel.className = "engine-library";

    workbench.append(partRail, inspector);
    shell.append(header, workbench, libraryPanel);
    root.append(shell);
    root.hidden = true;

    train.setPartSelectHandler?.((partId) => {
        if (!getEditablePart(partId)) return;
        selectedPartId = partId;
        renderPartRail();
        renderInspector();
    });

    renderAll();
    apply();

    return {
        open() {
            setBuilderOpen(true);
        },
        close() {
            setBuilderOpen(false);
        },
        toggle() {
            setBuilderOpen(!builderOpen);
        },
        get isOpen() {
            return builderOpen;
        },
    };

    function renderAll() {
        renderPartRail();
        renderInspector();
        renderLibrary();
    }

    function renderPartRail() {
        partRail.innerHTML = "";
        PARTS.forEach((part) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = part.id === selectedPartId ? "part-button selected" : "part-button";
            button.textContent = part.label;
            button.addEventListener("click", () => {
                selectedPartId = part.id;
                renderAll();
            });
            partRail.append(button);
        });
    }

    function renderInspector() {
        const part = getEditablePart(selectedPartId);
        inspector.innerHTML = "";

        const heading = document.createElement("h2");
        heading.textContent = part.label;
        inspector.append(heading);

        if (COSMETIC_PARTS.some((candidate) => candidate.id === selectedPartId)) {
            const badge = document.createElement("div");
            badge.className = "primitive-badge";
            badge.textContent = "Selected primitive";
            inspector.append(badge);
        }

        const colors = [part.color, ...(part.extraColors || [])].filter(Boolean);
        if (colors.length) {
            inspector.append(createSubhead("Paint"));
            const colorGrid = document.createElement("div");
            colorGrid.className = "paint-grid";
            colors.forEach((key) => colorGrid.append(createColorControl(key)));
            inspector.append(colorGrid);
        }

        if (part.ranges?.length) {
            inspector.append(createSubhead("Shape"));
            part.ranges.forEach((key) => inspector.append(createRangeControl(key)));
        }

        if (part.toggles?.length) {
            inspector.append(createSubhead("Parts"));
            const toggles = document.createElement("div");
            toggles.className = "toggle-row";
            part.toggles.forEach((key) => toggles.append(createToggleControl(key)));
            inspector.append(toggles);
        }

        inspector.append(createSubhead("Transform"));
        inspector.append(createTransformControls(part.id));

        const actions = document.createElement("div");
        actions.className = "editor-actions";
        actions.append(
            createButton("Randomize", () => {
                design = randomDesign(defaults);
                apply();
                renderAll();
            }),
            createButton("Reset", () => {
                design = { ...defaults };
                apply();
                renderAll();
            }),
        );
        inspector.append(actions);
    }

    function renderLibrary() {
        libraryPanel.innerHTML = "";
        libraryPanel.append(createSubhead("Saved Engines"));

        const saveRow = document.createElement("div");
        saveRow.className = "save-row";

        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.maxLength = 28;
        nameInput.placeholder = "Engine name";

        const saveButton = createButton("Save", () => {
            const name = nameInput.value.trim() || `Engine ${library.length + 1}`;
            const saved = {
                id: crypto.randomUUID(),
                name,
                design: { ...design },
                createdAt: Date.now(),
            };
            library = [saved, ...library].slice(0, 12);
            saveJson(LIBRARY_KEY, library);
            nameInput.value = "";
            renderLibrary();
        });

        saveRow.append(nameInput, saveButton);
        libraryPanel.append(saveRow);

        const list = document.createElement("div");
        list.className = "engine-list";
        if (!library.length) {
            const empty = document.createElement("p");
            empty.className = "empty-library";
            empty.textContent = "No saved engines";
            list.append(empty);
        }

        library.forEach((engine) => {
            const item = document.createElement("div");
            item.className = "engine-card";

            const swatches = document.createElement("div");
            swatches.className = "engine-swatches";
            ["bodyColor", "cabColor", "roofColor", "trimColor"].forEach((key) => {
                const swatch = document.createElement("span");
                swatch.style.background = engine.design[key];
                swatches.append(swatch);
            });

            const name = document.createElement("button");
            name.type = "button";
            name.className = "engine-name";
            name.textContent = engine.name;
            name.addEventListener("click", () => {
                design = { ...defaults, ...engine.design };
                apply();
                renderAll();
            });

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "engine-delete";
            remove.textContent = "x";
            remove.title = `Delete ${engine.name}`;
            remove.addEventListener("click", () => {
                library = library.filter((candidate) => candidate.id !== engine.id);
                saveJson(LIBRARY_KEY, library);
                renderLibrary();
            });

            item.append(swatches, name, remove);
            list.append(item);
        });

        libraryPanel.append(list);
    }

    function toggleBuilder() {
        setBuilderOpen(!builderOpen);
    }

    function setBuilderOpen(active) {
        builderOpen = Boolean(active);
        root.hidden = !builderOpen;
        document.body.classList.toggle("editor-collapsed", !builderOpen);
        options.onBuilderModeChange?.(builderOpen);
        header.querySelector(".icon-button").textContent = builderOpen ? "x" : "+";
        header.querySelector(".icon-button").title = builderOpen ? "Hide builder" : "Show builder";
    }

    function apply() {
        train.applyDesign(design);
        saveJson(CURRENT_KEY, design);
    }

    function createColorControl(key) {
        const label = document.createElement("label");
        label.className = "color-control";

        const input = document.createElement("input");
        input.type = "color";
        input.value = design[key];
        input.addEventListener("input", () => {
            design[key] = input.value;
            apply();
        });

        const text = document.createElement("span");
        text.textContent = COLOR_META[key];

        label.append(input, text);
        return label;
    }

    function createRangeControl(key) {
        const meta = RANGE_META[key];
        const label = document.createElement("label");
        label.className = "range-control";

        const text = document.createElement("span");
        text.textContent = meta.label;

        const value = document.createElement("output");
        value.textContent = formatScale(design[key]);

        const input = document.createElement("input");
        input.type = "range";
        input.min = meta.min;
        input.max = meta.max;
        input.step = meta.step;
        input.value = design[key];
        input.addEventListener("input", () => {
            design[key] = Number(input.value);
            value.textContent = formatScale(design[key]);
            apply();
        });

        label.append(text, value, input);
        return label;
    }

    function createToggleControl(key) {
        const label = document.createElement("label");
        label.className = "toggle-control";

        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = Boolean(design[key]);
        input.addEventListener("change", () => {
            design[key] = input.checked;
            apply();
        });

        const text = document.createElement("span");
        text.textContent = TOGGLE_META[key];

        label.append(input, text);
        return label;
    }

    function createTransformControls(partId) {
        const container = document.createElement("div");
        container.className = "transform-stack";

        TRANSFORM_GROUPS.forEach((group) => {
            const block = document.createElement("div");
            block.className = "transform-block";

            const title = document.createElement("div");
            title.className = "transform-title";
            title.textContent = group.title;
            block.append(title);

            group.suffixes.forEach((suffix, index) => {
                const key = `${partId}${suffix}`;
                block.append(createTransformControl(key, group.labels[index], group));
            });

            container.append(block);
        });

        const resetPart = createButton("Reset selected part", () => {
            TRANSFORM_GROUPS.flatMap((group) => group.suffixes).forEach((suffix) => {
                const key = `${partId}${suffix}`;
                design[key] = getDefaultTransformValue(key);
            });
            apply();
            renderAll();
        });
        resetPart.className = "part-reset-button";
        container.append(resetPart);

        return container;
    }

    function createTransformControl(key, axisLabel, group) {
        const row = document.createElement("label");
        row.className = "axis-control";
        const initialValue = Number.isFinite(Number(design[key]))
            ? Number(design[key])
            : getDefaultTransformValue(key);

        const axis = document.createElement("span");
        axis.textContent = axisLabel;

        const range = document.createElement("input");
        range.type = "range";
        range.min = group.min;
        range.max = group.max;
        range.step = group.step;
        range.value = initialValue;

        const value = document.createElement("input");
        value.type = "number";
        value.min = group.min;
        value.max = group.max;
        value.step = group.step;
        value.value = initialValue;

        const output = document.createElement("output");
        output.textContent = group.format(initialValue);

        const setValue = (nextValue) => {
            const clamped = clamp(Number(nextValue), group.min, group.max);
            design[key] = clamped;
            range.value = clamped;
            value.value = clamped;
            output.textContent = group.format(clamped);
            apply();
        };

        range.addEventListener("input", () => setValue(range.value));
        value.addEventListener("input", () => setValue(value.value));

        row.append(axis, range, value, output);
        return row;
    }
}

function createHeader(onToggle) {
    const header = document.createElement("div");
    header.className = "editor-header";

    const title = document.createElement("h1");
    title.textContent = "Engine Builder";

    const collapse = document.createElement("button");
    collapse.type = "button";
    collapse.className = "icon-button";
    collapse.textContent = "x";
    collapse.title = "Hide builder";
    collapse.addEventListener("click", onToggle);

    header.append(title, collapse);
    return header;
}

function getEditablePart(partId) {
    return PARTS.find((part) => part.id === partId)
        || COSMETIC_PARTS.find((part) => part.id === partId)
        || null;
}

function createSubhead(text) {
    const heading = document.createElement("h3");
    heading.textContent = text;
    return heading;
}

function createButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

function loadJson(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch {
        return fallback;
    }
}

function saveJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
}

function randomDesign(defaults) {
    const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
    return {
        ...defaults,
        bodyColor: palette[0],
        cabColor: palette[1],
        roofColor: palette[2],
        trimColor: palette[3],
        wheelColor: palette[4],
        brassColor: palette[5],
        boilerScale: randomRange(0.85, 1.22),
        cabScale: randomRange(0.86, 1.2),
        chimneyScale: randomRange(0.78, 1.38),
        wheelScale: randomRange(0.88, 1.18),
        showBell: Math.random() > 0.18,
        showFace: Math.random() > 0.12,
    };
}

function randomRange(min, max) {
    return Number((min + Math.random() * (max - min)).toFixed(2));
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function getDefaultTransformValue(key) {
    return key.includes("Scale") ? 1 : 0;
}

function formatScale(value) {
    return `${Math.round(Number(value) * 100)}%`;
}
