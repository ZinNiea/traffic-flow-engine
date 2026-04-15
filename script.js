(() => {
  // ---------------------------------------------------------------------------
  // 1) Domain constants and policy catalogs
  // ---------------------------------------------------------------------------
  // Enumerations and policy definitions are data-driven so new options can be added easily.
  const INTERSECTION_TYPES = {
    T_JUNCTION: { id: "T_JUNCTION", name: "삼거리", directions: ["N", "E", "W"] },
    CROSSROAD: { id: "CROSSROAD", name: "사거리", directions: ["N", "E", "S", "W"] }
  };

  const MOVEMENTS = {
    left: { id: "left", label: "좌회전" },
    straight: { id: "straight", label: "직진" },
    right: { id: "right", label: "우회전" }
  };

  const SIGNAL_POLICIES = {
    STRAIGHT_LEFT_SIMUL: {
      id: "STRAIGHT_LEFT_SIMUL",
      label: "직좌동시신호",
      phases: [
        {
          id: "N_STRAIGHT_LEFT",
          duration: 8,
          allowed: { N: ["straight", "left"] }
        },
        {
          id: "S_STRAIGHT_LEFT",
          duration: 8,
          allowed: { S: ["straight", "left"] }
        },
        {
          id: "E_STRAIGHT_LEFT",
          duration: 8,
          allowed: { E: ["straight", "left"] }
        },
        {
          id: "W_STRAIGHT_LEFT",
          duration: 8,
          allowed: { W: ["straight", "left"] }
        },
        {
          id: "ALL_WALK",
          duration: 5,
          allVehiclesStop: true,
          allCrosswalksGreen: true
        }
      ]
    },
    STRAIGHT_SIMUL: {
      id: "STRAIGHT_SIMUL",
      label: "직진동시신호",
      phases: [
        {
          id: "EW_STRAIGHT",
          duration: 8,
          allowed: { E: ["straight"], W: ["straight"] }
        },
        {
          id: "EW_LEFT",
          duration: 5,
          allowed: { E: ["left"], W: ["left"] }
        },
        {
          id: "NS_STRAIGHT",
          duration: 8,
          allowed: { N: ["straight"], S: ["straight"] }
        },
        {
          id: "NS_LEFT",
          duration: 5,
          allowed: { N: ["left"], S: ["left"] }
        },
        {
          id: "ALL_WALK",
          duration: 5,
          allVehiclesStop: true,
          allCrosswalksGreen: true
        }
      ]
    }
  };

  const BASE_SPAWN_RATE_PER_LANE = 0.65;
  const TICK_MS = 100;
  const MIN_LANE_COUNT = 1;
  const MAX_LANE_COUNT = 6;
  const MIN_PHASE_DURATION_SEC = 1;
  const MAX_PHASE_DURATION_SEC = 60;
  const CAR_LENGTH = 12;
  const CAR_GAP = 8;
  const MAX_QUEUE_PER_DIRECTION = 45;
  const ROAD_LANE_WIDTH = 26;
  const PEDESTRIAN_SPAWN_RATE = 0.08;
  const PEDESTRIAN_SPEED = {
    straight: { min: 0.018, max: 0.033 },
    diagonal: { min: 0.015, max: 0.027 }
  };
  const DIAGONAL_CROSSWALK_DIRS = ["D1", "D2"];
  const UNIFIED_STRAIGHT_LEFT_DURATION_KEY = "FOUR_DIR_STRAIGHT_LEFT";
  const STRAIGHT_LEFT_PHASE_IDS = ["N_STRAIGHT_LEFT", "S_STRAIGHT_LEFT", "E_STRAIGHT_LEFT", "W_STRAIGHT_LEFT"];
  const PHASE_LABELS = {
    N_STRAIGHT_LEFT: "북쪽 직진/좌회전",
    S_STRAIGHT_LEFT: "남쪽 직진/좌회전",
    E_STRAIGHT_LEFT: "동쪽 직진/좌회전",
    W_STRAIGHT_LEFT: "서쪽 직진/좌회전",
    EW_STRAIGHT: "동서 직진",
    EW_LEFT: "동서 좌회전",
    NS_STRAIGHT: "남북 직진",
    NS_LEFT: "남북 좌회전",
    ALL_WALK: "전방향 보행"
  };
  const MIN_SIGNAL_MS_TO_ENTER = {
    vehicle: {
      left: 2600,
      straight: 2200,
      right: 1600
    },
    pedestrian: 0,
    diagonalPedestrian: 0
  };

  // ---------------------------------------------------------------------------
  // 2) Runtime state and DOM references
  // ---------------------------------------------------------------------------
  const state = {
    config: {
      intersectionTypeId: INTERSECTION_TYPES.CROSSROAD.id,
      diagonalCrosswalkEnabled: true,
      laneRules: [
        { left: true, straight: true, right: false },
        { left: true, straight: true, right: true },
        { left: false, straight: true, right: true }
      ],
      turnProbabilities: {
        left: 20,
        straight: 60,
        right: 20
      },
      signalPolicyId: SIGNAL_POLICIES.STRAIGHT_LEFT_SIMUL.id,
      phaseDurations: {},
      laneCount: 3,
      crosswalks: {
        N: true,
        E: true,
        S: true,
        W: true
      }
    },
    sim: {
      status: "stopped",
      elapsedMs: 0,
      nextCarId: 1,
      directionState: {
        N: { laneQueues: [], stopLine: 0, greenLine: 0 },
        E: { laneQueues: [], stopLine: 0, greenLine: 0 },
        S: { laneQueues: [], stopLine: 0, greenLine: 0 },
        W: { laneQueues: [], stopLine: 0, greenLine: 0 }
      },
      exitingCars: [],
      turningCars: [],
      pedestrians: [],
      totalPassed: 0,
      throughputEvents: []
    }
  };

  const dom = {
    intersectionType: document.getElementById("intersectionType"),
    crosswalkOptions: document.getElementById("crosswalkOptions"),
    signalPolicy: document.getElementById("signalPolicy"),
    phaseDurations: document.getElementById("phaseDurations"),
    laneRules: document.getElementById("laneRules"),
    leftProbability: document.getElementById("leftProbability"),
    straightProbability: document.getElementById("straightProbability"),
    rightProbability: document.getElementById("rightProbability"),
    turnProbabilityHint: document.getElementById("turnProbabilityHint"),
    laneCount: document.getElementById("laneCount"),
    diagonalCrosswalkEnabled: document.getElementById("diagonalCrosswalkEnabled"),
    startBtn: document.getElementById("startBtn"),
    pauseBtn: document.getElementById("pauseBtn"),
    resetBtn: document.getElementById("resetBtn"),
    simStatus: document.getElementById("simStatus"),
    throughput: document.getElementById("throughput"),
    throughputPerMinute: document.getElementById("throughputPerMinute"),
    elapsedTime: document.getElementById("elapsedTime"),
    queueCount: document.getElementById("queueCount"),
    totalPassed: document.getElementById("totalPassed"),
    configSummary: document.getElementById("configSummary"),
    sidebarBlocks: document.getElementById("sidebarBlocks"),
    mainLayout: document.querySelector(".main-layout"),
    centerResizeHandle: document.getElementById("centerResizeHandle"),
    canvas: document.getElementById("simCanvas")
  };

  const ctx = dom.canvas.getContext("2d");
  let timerId = null;

  // ---------------------------------------------------------------------------
  // 3) Bootstrap
  // ---------------------------------------------------------------------------
  init();

  function init() {
    setupInitialControls();
    bindEvents();
    bindSidebarBlockDragAndDrop();
    bindCenterResizeHandle();
    syncViewFromState();
  }

  function bindSidebarBlockDragAndDrop() {
    if (!dom.sidebarBlocks) {
      return;
    }

    let draggingBlock = null;

    dom.sidebarBlocks.querySelectorAll(".sidebar-block").forEach((block) => {
      block.addEventListener("dragstart", () => {
        draggingBlock = block;
        block.classList.add("dragging");
      });

      block.addEventListener("dragend", () => {
        block.classList.remove("dragging");
        draggingBlock = null;
      });
    });

    dom.sidebarBlocks.addEventListener("dragover", (event) => {
      event.preventDefault();
      if (!draggingBlock) {
        return;
      }

      const nextBlock = findSidebarDropTarget(dom.sidebarBlocks, event.clientY, draggingBlock);
      if (!nextBlock) {
        dom.sidebarBlocks.append(draggingBlock);
      } else if (nextBlock !== draggingBlock) {
        dom.sidebarBlocks.insertBefore(draggingBlock, nextBlock);
      }
    });
  }

  function findSidebarDropTarget(container, pointerY, draggingBlock) {
    const candidates = [...container.querySelectorAll(".sidebar-block:not(.dragging)")]
      .filter((block) => block !== draggingBlock);

    let target = null;
    let closestOffset = Number.NEGATIVE_INFINITY;

    candidates.forEach((block) => {
      const rect = block.getBoundingClientRect();
      const offset = pointerY - rect.top - rect.height / 2;
      if (offset < 0 && offset > closestOffset) {
        closestOffset = offset;
        target = block;
      }
    });

    return target;
  }

  function bindCenterResizeHandle() {
    if (!dom.centerResizeHandle || !dom.mainLayout) {
      return;
    }

    const MIN_CENTER_GROW = -180;
    const MAX_CENTER_GROW = 560;

    dom.centerResizeHandle.addEventListener("pointerdown", (event) => {
      if (window.innerWidth <= 1024) {
        return;
      }

      event.preventDefault();
      dom.centerResizeHandle.setPointerCapture(event.pointerId);

      const startX = event.clientX;
      const startGrow = getCurrentCenterGrow();
      document.body.classList.add("is-resizing");

      const onPointerMove = (moveEvent) => {
        const deltaX = moveEvent.clientX - startX;
        const nextGrow = clampValue(startGrow + deltaX, MIN_CENTER_GROW, MAX_CENTER_GROW);
        setCenterGrow(nextGrow);
        drawScene();
      };

      const onPointerEnd = (endEvent) => {
        dom.centerResizeHandle.releasePointerCapture(endEvent.pointerId);
        document.body.classList.remove("is-resizing");
        dom.centerResizeHandle.removeEventListener("pointermove", onPointerMove);
        dom.centerResizeHandle.removeEventListener("pointerup", onPointerEnd);
        dom.centerResizeHandle.removeEventListener("pointercancel", onPointerEnd);
      };

      dom.centerResizeHandle.addEventListener("pointermove", onPointerMove);
      dom.centerResizeHandle.addEventListener("pointerup", onPointerEnd);
      dom.centerResizeHandle.addEventListener("pointercancel", onPointerEnd);
    });
  }

  function getCurrentCenterGrow() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--center-grow").trim();
    const parsed = Number.parseFloat(raw.replace("px", ""));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function setCenterGrow(growPx) {
    document.documentElement.style.setProperty("--center-grow", `${Math.round(growPx)}px`);
  }

  function clampValue(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function setupInitialControls() {
    populateSelect(dom.intersectionType, INTERSECTION_TYPES, "name", state.config.intersectionTypeId);
    populateSelect(dom.signalPolicy, SIGNAL_POLICIES, "label", state.config.signalPolicyId);
    initializePhaseDurations();
    rebuildPhaseDurationOptions();
    syncTurnProbabilityInputs();
    dom.diagonalCrosswalkEnabled.checked = state.config.diagonalCrosswalkEnabled;
  }

  function syncViewFromState() {
    normalizeLaneRules();
    rebuildLaneRulesOptions();
    rebuildCrosswalkOptions();
    updateSummary();
    updateStats();
    drawScene();
  }

  function populateSelect(selectEl, sourceObj, labelKey, selectedId) {
    selectEl.innerHTML = "";
    Object.values(sourceObj).forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item[labelKey];
      option.selected = item.id === selectedId;
      selectEl.append(option);
    });
  }

  function bindEvents() {
    dom.intersectionType.addEventListener("change", () => {
      state.config.intersectionTypeId = dom.intersectionType.value;
      normalizeCrosswalksForIntersection();
      rebuildCrosswalkOptions();
      applyGeometry();
      updateSummary();
      drawScene();
    });

    dom.signalPolicy.addEventListener("change", () => {
      state.config.signalPolicyId = dom.signalPolicy.value;
      rebuildPhaseDurationOptions();
      updateSummary();
      drawScene();
    });

    dom.diagonalCrosswalkEnabled.addEventListener("change", () => {
      state.config.diagonalCrosswalkEnabled = dom.diagonalCrosswalkEnabled.checked;
      updateSummary();
      drawScene();
    });

    dom.laneCount.addEventListener("change", () => {
      const normalized = parseBoundedInt(dom.laneCount.value, {
        min: MIN_LANE_COUNT,
        max: MAX_LANE_COUNT,
        fallback: 3
      });
      state.config.laneCount = normalized;
      dom.laneCount.value = String(normalized);
      normalizeLaneRules();
      rebuildLaneRulesOptions();
      updateSummary();
      applyGeometry();
      drawScene();
    });

    [dom.leftProbability, dom.straightProbability, dom.rightProbability].forEach((input) => {
      input.addEventListener("change", () => {
        updateTurnProbabilitiesFromInputs();
        updateSummary();
      });
    });

    dom.startBtn.addEventListener("click", startSimulation);
    dom.pauseBtn.addEventListener("click", pauseSimulation);
    dom.resetBtn.addEventListener("click", resetSimulation);

    window.addEventListener("resize", () => {
      drawScene();
    });
  }

  function normalizeLaneRules() {
    const laneCount = getOneWayLaneCount();
    const nextRules = [];

    for (let i = 0; i < laneCount; i += 1) {
      const existing = state.config.laneRules[i];
      if (existing) {
        nextRules.push({
          left: Boolean(existing.left),
          straight: Boolean(existing.straight),
          right: Boolean(existing.right)
        });
      } else {
        nextRules.push(defaultLaneRule(i, laneCount));
      }
    }

    state.config.laneRules = nextRules;
    enforceLaneDependencyConstraints();
  }

  function rebuildLaneRulesOptions() {
    dom.laneRules.innerHTML = "";
    const laneCount = getOneWayLaneCount();

    for (let laneNo = 1; laneNo <= laneCount; laneNo += 1) {
      const laneIdx = laneNo - 1;
      const availability = getLaneAvailability(laneIdx);
      const mandatory = getMandatoryMovements(laneIdx, laneCount);
      const laneRule = state.config.laneRules[laneIdx];

      const row = document.createElement("div");
      row.className = "lane-rule-row";

      const label = document.createElement("span");
      label.textContent = `${laneNo}차선`;

      const optionsWrap = document.createElement("div");
      optionsWrap.className = "lane-rule-options";

      Object.values(MOVEMENTS).forEach((movement) => {
        const optionLabel = document.createElement("label");
        optionLabel.className = "lane-option";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = laneRule[movement.id];

        const isDisabledByConstraint = !availability[movement.id];
        const isMandatory = mandatory[movement.id];
        checkbox.disabled = isDisabledByConstraint || isMandatory;

        checkbox.addEventListener("change", () => {
          laneRule[movement.id] = checkbox.checked;
          enforceLaneDependencyConstraints();
          rebuildLaneRulesOptions();
          updateSummary();
          drawScene();
        });

        const text = document.createElement("span");
        text.textContent = movement.label;

        if (isDisabledByConstraint || isMandatory) {
          optionLabel.classList.add("is-disabled");
        }

        optionLabel.append(checkbox, text);
        optionsWrap.append(optionLabel);
      });

      row.append(label, optionsWrap);
      dom.laneRules.append(row);
    }

    const helper = document.createElement("p");
    helper.className = "helper-text";
    helper.textContent = "비활성 체크박스는 인접 차선 제약 또는 필수 규칙(좌측 끝 좌회전 포함, 우측 끝 우회전 포함)으로 자동 제한됩니다.";
    dom.laneRules.append(helper);
  }

  function defaultLaneRule(laneIndex, laneCount) {
    if (laneIndex === 0) {
      return { left: true, straight: true, right: false };
    }

    if (laneIndex === laneCount - 1) {
      return { left: false, straight: true, right: true };
    }

    return { left: true, straight: true, right: true };
  }

  function getLaneAvailability(laneIndex) {
    const laneCount = getOneWayLaneCount();
    const laneRules = state.config.laneRules;
    const availability = { left: true, straight: true, right: true };

    if (laneIndex === 0) {
      availability.right = false;
    }

    if (laneIndex === laneCount - 1) {
      availability.left = false;
    }

    if (laneIndex > 0) {
      const leftNeighbor = laneRules[laneIndex - 1];
      const isLeftNeighborStraightLeft = leftNeighbor.left && leftNeighbor.straight;
      if (isLeftNeighborStraightLeft) {
        availability.left = false;
      }
    }

    if (laneIndex < laneCount - 1) {
      const rightNeighbor = laneRules[laneIndex + 1];
      const isRightNeighborStraightRight = rightNeighbor.right && rightNeighbor.straight;
      if (isRightNeighborStraightRight) {
        availability.right = false;
      }
    }

    return availability;
  }

  function getMandatoryMovements(laneIndex, laneCount) {
    const mandatory = { left: false, straight: false, right: false };

    if (laneIndex === 0) {
      mandatory.left = true;
    }

    if (laneIndex === laneCount - 1) {
      mandatory.right = true;
    }

    return mandatory;
  }

  function enforceLaneDependencyConstraints() {
    const laneCount = getOneWayLaneCount();

    for (let iteration = 0; iteration < 4; iteration += 1) {
      let changed = false;

      for (let laneIdx = 0; laneIdx < laneCount; laneIdx += 1) {
        const rule = state.config.laneRules[laneIdx];
        const availability = getLaneAvailability(laneIdx);
        const mandatory = getMandatoryMovements(laneIdx, laneCount);

        ["left", "straight", "right"].forEach((movement) => {
          if (!availability[movement] && rule[movement]) {
            rule[movement] = false;
            changed = true;
          }

          if (mandatory[movement] && !rule[movement]) {
            rule[movement] = true;
            changed = true;
          }
        });

        const hasAnyEnabledSelection =
          (availability.left && rule.left) ||
          (availability.straight && rule.straight) ||
          (availability.right && rule.right);

        if (!hasAnyEnabledSelection) {
          rule.left = false;
          rule.straight = false;
          rule.right = false;

          if (availability.straight) {
            rule.straight = true;
          } else if (availability.left) {
            rule.left = true;
          } else if (availability.right) {
            rule.right = true;
          }

          if (mandatory.left) {
            rule.left = true;
          }

          if (mandatory.right) {
            rule.right = true;
          }

          changed = true;
        }
      }

      if (!changed) {
        break;
      }
    }
  }

  function normalizeCrosswalksForIntersection() {
    const dirs = getActiveDirections();
    Object.keys(state.config.crosswalks).forEach((dir) => {
      if (!dirs.includes(dir)) {
        state.config.crosswalks[dir] = false;
      }
    });

    dirs.forEach((dir) => {
      if (typeof state.config.crosswalks[dir] === "undefined") {
        state.config.crosswalks[dir] = true;
      }
    });
  }

  function rebuildCrosswalkOptions() {
    dom.crosswalkOptions.innerHTML = "";
    const dirs = getActiveDirections();

    dirs.forEach((dir) => {
      const wrapper = document.createElement("label");
      wrapper.className = "checkbox-item";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = state.config.crosswalks[dir];
      checkbox.addEventListener("change", () => {
        state.config.crosswalks[dir] = checkbox.checked;
        updateSummary();
      });

      const txt = document.createElement("span");
      txt.textContent = `${toDirectionLabel(dir)} 방향`;

      wrapper.append(checkbox, txt);
      dom.crosswalkOptions.append(wrapper);
    });
  }

  function initializePhaseDurations() {
    Object.values(SIGNAL_POLICIES).forEach((policy) => {
      if (!state.config.phaseDurations[policy.id]) {
        state.config.phaseDurations[policy.id] = {};
      }

      policy.phases.forEach((phase) => {
        const durationKey = getPhaseDurationKey(policy.id, phase.id);
        if (!Number.isFinite(state.config.phaseDurations[policy.id][durationKey])) {
          const legacyPhaseDuration = state.config.phaseDurations[policy.id][phase.id];
          state.config.phaseDurations[policy.id][durationKey] = Number.isFinite(legacyPhaseDuration)
            ? legacyPhaseDuration
            : phase.duration;
        }
      });
    });
  }

  function rebuildPhaseDurationOptions() {
    const policy = SIGNAL_POLICIES[state.config.signalPolicyId];
    dom.phaseDurations.innerHTML = "";
    const seenKeys = new Set();

    policy.phases.forEach((phase) => {
      const durationKey = getPhaseDurationKey(policy.id, phase.id);
      if (seenKeys.has(durationKey)) {
        return;
      }

      seenKeys.add(durationKey);

      const row = document.createElement("div");
      row.className = "phase-duration-row";

      const label = document.createElement("span");
      label.textContent = getPhaseDurationLabel(policy.id, phase.id);

      const input = document.createElement("input");
      input.type = "number";
      input.min = "1";
      input.max = "60";
      input.step = "1";
      input.value = String(getPhaseDurationSec(policy.id, phase.id));

      input.addEventListener("change", () => {
        const normalized = parseBoundedInt(input.value, {
          min: MIN_PHASE_DURATION_SEC,
          max: MAX_PHASE_DURATION_SEC,
          fallback: phase.duration
        });
        state.config.phaseDurations[policy.id][durationKey] = normalized;
        input.value = String(normalized);
        updateSummary();
      });

      row.append(label, input);
      dom.phaseDurations.append(row);
    });
  }

  function phaseLabel(phase) {
    return PHASE_LABELS[phase.id] || phase.id;
  }

  function startSimulation() {
    if (state.sim.status === "running") {
      return;
    }

    if (state.sim.status === "stopped") {
      applyGeometry();
    }

    state.sim.status = "running";
    updateStats();

    if (!timerId) {
      timerId = window.setInterval(simulationTick, TICK_MS);
    }
  }

  function pauseSimulation() {
    if (state.sim.status !== "running") {
      return;
    }

    state.sim.status = "paused";
    updateStats();
  }

  function resetSimulation() {
    resetSimulationState();
    updateStats();
    drawScene();
  }

  function resetSimulationState() {
    state.sim.status = "stopped";
    state.sim.elapsedMs = 0;
    state.sim.nextCarId = 1;
    state.sim.totalPassed = 0;
    state.sim.throughputEvents = [];
    state.sim.exitingCars = [];
    state.sim.turningCars = [];
    state.sim.pedestrians = [];

    Object.keys(state.sim.directionState).forEach((dir) => {
      state.sim.directionState[dir].laneQueues = createEmptyLaneQueues(getOneWayLaneCount());
    });
  }

  function simulationTick() {
    if (state.sim.status !== "running") {
      return;
    }

    state.sim.elapsedMs += TICK_MS;

    runSimulationStep();
    trimThroughputEvents();
    updateStats();
    drawScene();
  }

  function runSimulationStep() {
    spawnVehicles();
    spawnPedestrians();
    moveVehicles();
    moveExitingCars();
    moveTurningCars();
    movePedestrians();
  }

  // ---------------------------------------------------------------------------
  // 4) Simulation model updates (spawn/move/stats)
  // ---------------------------------------------------------------------------

  function spawnVehicles() {
    const dirs = getActiveDirections();
    const perTickProbability = BASE_SPAWN_RATE_PER_LANE / (1000 / TICK_MS);

    dirs.forEach((dir) => {
      const laneQueues = state.sim.directionState[dir].laneQueues;
      const totalInDirection = laneQueues.reduce((sum, laneQueue) => sum + laneQueue.length, 0);
      if (totalInDirection >= MAX_QUEUE_PER_DIRECTION) {
        return;
      }

      laneQueues.forEach((laneQueue, laneIdx) => {
        if (Math.random() < perTickProbability) {
          const movement = pickMovementForLane(laneIdx);
          laneQueue.push({
            id: state.sim.nextCarId++,
            progress: 0,
            color: colorByDirection(dir),
            laneIndex: laneIdx,
            movement
          });
        }
      });
    });
  }

  function spawnPedestrians() {
    const dirs = getActiveDirections();
    const signalInfo = getActiveSignalInfo();
    const activeSignal = signalInfo.phase;
    const remainingMs = signalInfo.remainingMs;

    dirs.forEach((dir) => {
      if (!isCrosswalkGreen(dir, activeSignal)) {
        return;
      }

      const existingOnCrosswalk = state.sim.pedestrians.filter((p) => p.crosswalkDir === dir).length;
      if (existingOnCrosswalk >= 5) {
        return;
      }

      const speed = randomPedestrianSpeed(false);
      const crossingTimeMs = crossingTimeMsForSpeed(speed);
      const requiredEntryWindowMs = Math.max(requiredSignalMsForPedestrianEntry(dir), crossingTimeMs);
      if (remainingMs < requiredEntryWindowMs) {
        return;
      }

      if (Math.random() < PEDESTRIAN_SPAWN_RATE) {
        state.sim.pedestrians.push({
          id: state.sim.nextCarId++,
          crosswalkDir: dir,
          progress: 0,
          speed,
          reverse: Math.random() < 0.5
        });
      }
    });

    if (state.config.diagonalCrosswalkEnabled && activeSignal && activeSignal.allCrosswalksGreen) {
      DIAGONAL_CROSSWALK_DIRS.forEach((kind) => {
        const existing = state.sim.pedestrians.filter((p) => p.crosswalkDir === kind).length;
        if (existing >= 4) {
          return;
        }

        const speed = randomPedestrianSpeed(true);
        const crossingTimeMs = crossingTimeMsForSpeed(speed);
        const requiredEntryWindowMs = Math.max(requiredSignalMsForPedestrianEntry(kind), crossingTimeMs);
        if (remainingMs < requiredEntryWindowMs) {
          return;
        }

        if (Math.random() < PEDESTRIAN_SPAWN_RATE * 1.2) {
          state.sim.pedestrians.push({
            id: state.sim.nextCarId++,
            crosswalkDir: kind,
            progress: 0,
            speed,
            reverse: Math.random() < 0.5
          });
        }
      });
    }
  }

  function moveVehicles() {
    const dirs = getActiveDirections();
    const signalInfo = getActiveSignalInfo();
    const activeSignal = signalInfo.phase;
    const remainingMs = signalInfo.remainingMs;
    const allVehiclesStop = Boolean(activeSignal && activeSignal.allVehiclesStop);

    dirs.forEach((dir) => {
      const dirState = state.sim.directionState[dir];

      dirState.laneQueues.forEach((laneQueue, laneIdx) => {
        for (let i = 0; i < laneQueue.length; i += 1) {
          const car = laneQueue[i];
          if (!isMovementAllowedForLane(laneIdx, car.movement)) {
            car.movement = fallbackMovementForLane(laneIdx);
          }

          const frontCar = laneQueue[i - 1];
          const maxProgressByQueue = frontCar ? frontCar.progress - (CAR_LENGTH + CAR_GAP) : Number.POSITIVE_INFINITY;
          const movementCanPass = allVehiclesStop ? false : isMovementGreen(dir, car.movement, activeSignal);
          const rightTurnBlocked = car.movement === "right" && isRightTurnBlockedByPedestrians(dir, activeSignal);
          const blockedByCrossingPedestrians = isMovementBlockedByCrossingPedestrians(dir, car.movement);
          const hasEnteredIntersection = car.progress > dirState.stopLine;
          const enoughSignalTimeForEntry = remainingMs >= requiredSignalMsForVehicleEntry(car.movement);

          let desiredProgress = car.progress + speedForLaneConstraint(laneIdx);

          // Cars already past stop line keep clearing intersection even if the phase changes.
          const signalAllowsMovement = hasEnteredIntersection
            || (car.movement === "right"
              ? !allVehiclesStop && enoughSignalTimeForEntry
              : movementCanPass && enoughSignalTimeForEntry);
          const stopLimit = signalAllowsMovement
            && !(rightTurnBlocked && !hasEnteredIntersection)
            && !(blockedByCrossingPedestrians && !hasEnteredIntersection)
            ? dirState.greenLine
            : dirState.stopLine;
          desiredProgress = Math.min(desiredProgress, stopLimit);

          desiredProgress = Math.min(desiredProgress, maxProgressByQueue);
          car.progress = Math.max(car.progress, desiredProgress);
        }

        // Remove cars that crossed the green line limit and count throughput.
        while (laneQueue.length > 0 && laneQueue[0].progress >= dirState.greenLine) {
          const passedCar = laneQueue.shift();

          state.sim.totalPassed += 1;
          state.sim.throughputEvents.push(state.sim.elapsedMs);

          if (passedCar.movement === "straight") {
            state.sim.exitingCars.push(createExitingCar(dir, passedCar));
          } else {
            state.sim.turningCars.push(createTurningCar(dir, passedCar));
          }
        }
      });
    });
  }

  function moveExitingCars() {
    state.sim.exitingCars = state.sim.exitingCars.filter((car) => {
      car.progress = Math.min(1, car.progress + car.speed);
      return car.progress < 1;
    });
  }

  function moveTurningCars() {
    state.sim.turningCars = state.sim.turningCars.filter((car) => {
      car.progress = Math.min(1, car.progress + car.speed);
      if (car.progress >= 1) {
        state.sim.totalPassed += 1;
        state.sim.throughputEvents.push(state.sim.elapsedMs);
        return false;
      }
      return true;
    });
  }

  function movePedestrians() {
    const activeSignal = getActiveSignalGroup();
    const diagonalActive = Boolean(activeSignal && activeSignal.allCrosswalksGreen && state.config.diagonalCrosswalkEnabled);

    state.sim.pedestrians = state.sim.pedestrians.filter((ped) => {
      const hasStartedCrossing = ped.progress > 0;

      if (isDiagonalCrosswalkDir(ped.crosswalkDir)) {
        if (!diagonalActive && !hasStartedCrossing) {
          return false;
        }
      } else if (!isCrosswalkGreen(ped.crosswalkDir, activeSignal) && !hasStartedCrossing) {
        return false;
      }

      ped.progress += ped.speed;
      return ped.progress <= 1;
    });
  }

  function trimThroughputEvents() {
    const threshold = state.sim.elapsedMs - 1000;
    state.sim.throughputEvents = state.sim.throughputEvents.filter((t) => t >= threshold);
  }

  function updateStats() {
    dom.simStatus.textContent = statusLabel(state.sim.status);
    dom.throughput.textContent = String(state.sim.throughputEvents.length);
    dom.throughputPerMinute.textContent = String(getPerMinuteThroughput());
    dom.elapsedTime.textContent = formatElapsedTime(state.sim.elapsedMs);
    dom.queueCount.textContent = String(totalQueueCount());
    dom.totalPassed.textContent = String(state.sim.totalPassed);
  }

  function getPerMinuteThroughput() {
    if (state.sim.elapsedMs <= 0) {
      return 0;
    }

    const elapsedMinutes = state.sim.elapsedMs / 60000;
    if (elapsedMinutes <= 0) {
      return 0;
    }

    return Math.round(state.sim.totalPassed / elapsedMinutes);
  }

  function formatElapsedTime(elapsedMs) {
    const totalSec = Math.floor(elapsedMs / 1000);
    const minutes = Math.floor(totalSec / 60);
    const seconds = totalSec % 60;

    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function updateSummary() {
    const intersection = INTERSECTION_TYPES[state.config.intersectionTypeId];
    const signalPolicy = SIGNAL_POLICIES[state.config.signalPolicyId];
    const phaseDurationsText = getPhaseDurationSummaryItems(signalPolicy)
      .map((item) => `${item.label}:${item.seconds}초`)
      .join(" | ");
    const laneRuleText = state.config.laneRules
      .map((rule, idx) => `${idx + 1}차선:${laneRuleLabel(rule)}`)
      .join(" | ");

    const activeCrosswalkText = getActiveDirections()
      .filter((dir) => state.config.crosswalks[dir])
      .map((dir) => toDirectionLabel(dir))
      .join(", ");

    const summaryItems = [
      `교차로: ${intersection.name}`,
      `신호 정책: ${signalPolicy.label}`,
      `페이즈 시간: ${phaseDurationsText}`,
      `차선별 제약: ${laneRuleText}`,
      `생성 확률: 좌 ${state.config.turnProbabilities.left}% / 직 ${state.config.turnProbabilities.straight}% / 우 ${state.config.turnProbabilities.right}%`,
      `차선 수: 편도 ${state.config.laneCount}차선`,
      `활성 횡단보도: ${activeCrosswalkText || "없음"}`
    ];

    dom.configSummary.innerHTML = "";
    summaryItems.forEach((text) => {
      const li = document.createElement("li");
      li.textContent = text;
      dom.configSummary.append(li);
    });
  }

  function drawScene() {
    const w = dom.canvas.width;
    const h = dom.canvas.height;

    ctx.clearRect(0, 0, w, h);
    drawRoads(w, h);
    drawLaneNumbers(w, h);
    drawLaneQueueCounts(w, h);
    drawCrosswalks(w, h);
    drawDiagonalCrosswalks(w, h);
    drawCrosswalkSignals(w, h);
    drawPedestrians(w, h);
    drawStopLines(w, h);
    drawSignals(w, h);
    drawVehicles(w, h);
    drawExitingCars(w, h);
    drawTurningCars(w, h);
    drawLegend(w);
  }

  // ---------------------------------------------------------------------------
  // 5) Rendering (canvas)
  // ---------------------------------------------------------------------------

  function drawRoads(w, h) {
    const geometry = getIntersectionGeometry(w, h);
    const { centerX, centerY, halfRoad } = geometry;
    const dirs = getActiveDirections();
    const verticalGaps = getDividerGapRanges(true, geometry);
    const horizontalGaps = getDividerGapRanges(false, geometry);
    const oneWayLaneCount = getOneWayLaneCount();

    ctx.fillStyle = "#2e333a";

    if (dirs.includes("N") || dirs.includes("S")) {
      ctx.fillRect(centerX - halfRoad, 0, halfRoad * 2, h);
      drawCenterSolidLine(centerX, 0, h, true, verticalGaps);
      drawLaneSeparators(centerX, 0, h, oneWayLaneCount, true, verticalGaps);
    }

    if (dirs.includes("E") || dirs.includes("W")) {
      ctx.fillRect(0, centerY - halfRoad, w, halfRoad * 2);
      drawCenterSolidLine(centerY, 0, w, false, horizontalGaps);
      drawLaneSeparators(centerY, 0, w, oneWayLaneCount, false, horizontalGaps);
    }
  }

  function drawCenterSolidLine(anchor, start, length, vertical, gaps) {
    ctx.save();
    ctx.strokeStyle = "#f5d65e";
    ctx.setLineDash([]);
    ctx.lineWidth = 3;

    drawSegmentedLineWithGaps(anchor, start, start + length, vertical, gaps);

    ctx.restore();
  }

  function drawLaneSeparators(anchor, start, length, laneCount, vertical, gaps) {
    if (laneCount <= 1) {
      return;
    }

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.5;

    for (let i = 1; i < laneCount; i += 1) {
      const negativeSide = anchor - i * ROAD_LANE_WIDTH;
      const positiveSide = anchor + i * ROAD_LANE_WIDTH;

      drawSegmentedLineWithGaps(negativeSide, start, start + length, vertical, gaps);
      drawSegmentedLineWithGaps(positiveSide, start, start + length, vertical, gaps);
    }

    ctx.restore();
  }

  function getDividerGapRanges(vertical, geometry) {
    if (vertical) {
      return [[geometry.stopLine.N, geometry.stopLine.S]];
    }

    return [[geometry.stopLine.W, geometry.stopLine.E]];
  }

  function drawSegmentedLineWithGaps(anchor, start, end, vertical, gaps) {
    const normalized = [...gaps]
      .map((gap) => [Math.max(start, gap[0]), Math.min(end, gap[1])])
      .filter((gap) => gap[1] > gap[0])
      .sort((a, b) => a[0] - b[0]);

    let cursor = start;
    normalized.forEach((gap) => {
      drawLineSegment(anchor, cursor, gap[0], vertical);
      cursor = Math.max(cursor, gap[1]);
    });

    drawLineSegment(anchor, cursor, end, vertical);
  }

  function drawLineSegment(anchor, segStart, segEnd, vertical) {
    if (segEnd <= segStart) {
      return;
    }

    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(anchor, segStart);
      ctx.lineTo(anchor, segEnd);
    } else {
      ctx.moveTo(segStart, anchor);
      ctx.lineTo(segEnd, anchor);
    }
    ctx.stroke();
  }

  function drawLaneNumbers(w, h) {
    const geometry = getIntersectionGeometry(w, h);
    const oneWayLaneCount = getOneWayLaneCount();
    const { centerX, centerY, stopLine } = geometry;

    ctx.save();
    ctx.fillStyle = "rgba(245, 248, 255, 0.95)";
    ctx.font = "10px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let laneIdx = 0; laneIdx < oneWayLaneCount; laneIdx += 1) {
      const laneNo = laneIdx + 1;

      const nOffset = laneCenterOffset("N", laneIdx, oneWayLaneCount);
      const sOffset = laneCenterOffset("S", laneIdx, oneWayLaneCount);
      const wOffset = laneCenterOffset("W", laneIdx, oneWayLaneCount);
      const eOffset = laneCenterOffset("E", laneIdx, oneWayLaneCount);

      ctx.fillText(String(laneNo), centerX + nOffset, stopLine.N - 18);
      ctx.fillText(String(laneNo), centerX + sOffset, stopLine.S + 18);
      ctx.fillText(String(laneNo), stopLine.W - 18, centerY + wOffset);
      ctx.fillText(String(laneNo), stopLine.E + 18, centerY + eOffset);
    }

    ctx.restore();
  }

  function drawLaneQueueCounts(w, h) {
    const geometry = getIntersectionGeometry(w, h);
    const oneWayLaneCount = getOneWayLaneCount();
    const { centerX, centerY, crosswalk } = geometry;

    getActiveDirections().forEach((dir) => {
      const laneQueues = state.sim.directionState[dir].laneQueues;
      for (let laneIdx = 0; laneIdx < oneWayLaneCount; laneIdx += 1) {
        const queueCount = laneQueues[laneIdx] ? laneQueues[laneIdx].length : 0;
        const laneCenter = laneCenterOffset(dir, laneIdx, oneWayLaneCount);
        const pos = laneQueueCountPosition(dir, w, h, centerX, centerY, laneCenter);
        drawCountBadge(pos.x, pos.y, queueCount);
      }
    });
  }

  function laneQueueCountPosition(dir, w, h, centerX, centerY, laneCenter) {
    const roadStartOffset = 28;

    if (dir === "N") return { x: centerX + laneCenter, y: roadStartOffset };
    if (dir === "S") return { x: centerX + laneCenter, y: h - roadStartOffset };
    if (dir === "W") return { x: roadStartOffset, y: centerY + laneCenter };
    return { x: w - roadStartOffset, y: centerY + laneCenter };
  }

  function drawCountBadge(x, y, count) {
    const text = String(count);
    const w = 18;
    const h = 14;

    ctx.save();
    ctx.fillStyle = count > 0 ? "#ef4444" : "#0b1220";
    ctx.fillRect(x - w / 2, y - h / 2, w, h);

    ctx.fillStyle = count > 0 ? "#fff7ed" : "#93c5fd";
    ctx.font = "10px Segoe UI";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawCrosswalks(w, h) {
    const dirs = getActiveDirections();
    const geometry = getIntersectionGeometry(w, h);

    dirs.forEach((dir) => {
      if (!state.config.crosswalks[dir]) {
        return;
      }

      drawCrosswalkForDirection(dir, geometry);
    });
  }

  function drawCrosswalkForDirection(dir, geometry) {
    const { centerX, centerY, halfRoad, crosswalk } = geometry;
    const stripeThickness = 6;
    const gap = 5;
    const extent = halfRoad * 2 - 10;
    const stripeCount = Math.max(6, Math.floor(extent / (stripeThickness + gap)));
    const totalStripeSize = stripeCount * stripeThickness + (stripeCount - 1) * gap;
    const range = crosswalk[dir];

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.95)";

    if (dir === "N" || dir === "S") {
      const startX = centerX - totalStripeSize / 2;
      const stripeY = range.start;

      for (let i = 0; i < stripeCount; i += 1) {
        const x = startX + i * (stripeThickness + gap);
        ctx.fillRect(x, stripeY, stripeThickness, range.end - range.start);
      }
    } else {
      const startY = centerY - totalStripeSize / 2;
      const stripeX = range.start;

      for (let i = 0; i < stripeCount; i += 1) {
        const y = startY + i * (stripeThickness + gap);
        ctx.fillRect(stripeX, y, range.end - range.start, stripeThickness);
      }
    }

    ctx.restore();
  }

  function drawDiagonalCrosswalks(w, h) {
    const geometry = getIntersectionGeometry(w, h);
    const activePhase = getActiveSignalGroup();

    if (!state.config.diagonalCrosswalkEnabled) {
      return;
    }

    const isGreenPhase = Boolean(activePhase && activePhase.allCrosswalksGreen);
    drawDiagonalCrosswalk(geometry, true, isGreenPhase);
    drawDiagonalCrosswalk(geometry, false, isGreenPhase);
  }

  function drawDiagonalCrosswalk(geometry, leftToRight, isGreenPhase) {
    const { centerX, centerY, halfRoad } = geometry;
    const stripeCount = 8;
    const stripeThickness = 6;
    const gap = 6;
    const size = halfRoad * 1.6;
    const step = (size * 2 - stripeThickness) / (stripeCount - 1);

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(leftToRight ? -Math.PI / 4 : Math.PI / 4);
    ctx.fillStyle = isGreenPhase ? "rgba(255,255,255,0.96)" : "rgba(255,255,255,0.6)";

    for (let i = 0; i < stripeCount; i += 1) {
      const offset = -size + i * step;
      ctx.fillRect(offset, -stripeThickness / 2, gap, stripeThickness);
    }

    ctx.restore();
  }

  function drawStopLines(w, h) {
    const dirs = getActiveDirections();
    const geometry = getIntersectionGeometry(w, h);
    const { centerX, centerY, halfRoad, stopLine } = geometry;

    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;

    dirs.forEach((dir) => {
      const value = stopLine[dir];
      ctx.beginPath();
      if (dir === "N" || dir === "S") {
        ctx.moveTo(centerX - halfRoad + 2, value);
        ctx.lineTo(centerX + halfRoad - 2, value);
      } else {
        ctx.moveTo(value, centerY - halfRoad + 2);
        ctx.lineTo(value, centerY + halfRoad - 2);
      }
      ctx.stroke();
    });

    ctx.restore();
  }

  function drawSignals(w, h) {
    const dirs = getActiveDirections();
    const signalInfo = getActiveSignalInfo();
    const activePhase = signalInfo.phase;
    const remainingMs = signalInfo.remainingMs;
    const centerX = w / 2;
    const centerY = h / 2;

    dirs.forEach((dir) => {
      const pos = signalPosition(dir, centerX, centerY);
      const leftAllowed = isMovementGreen(dir, "left", activePhase);
      const straightAllowed = isMovementGreen(dir, "straight", activePhase);
      const allStop = Boolean(activePhase && activePhase.allVehiclesStop);
      const leftYellow = isMovementYellow("left", leftAllowed, allStop, remainingMs);
      const straightYellow = isMovementYellow("straight", straightAllowed, allStop, remainingMs);
      const leftGreen = leftAllowed && !leftYellow;
      const straightGreen = straightAllowed && !straightYellow;
      const redOn = allStop || (!leftGreen && !straightGreen && !leftYellow && !straightYellow);

      ctx.save();
      ctx.fillStyle = "#1f232a";
      ctx.fillRect(pos.x - 30, pos.y - 10, 60, 20);

      drawLamp(pos.x - 21, pos.y, "red", redOn);
      drawLamp(pos.x - 7, pos.y, "yellow", leftYellow || straightYellow);
      drawLeftTurnLamp(pos.x + 7, pos.y, leftGreen);
      drawLamp(pos.x + 21, pos.y, "green", straightGreen);

      ctx.fillStyle = "#ffffff";
      ctx.font = "11px Segoe UI";
      ctx.fillText(toDirectionLabel(dir), pos.x - 4, pos.y + 22);
      ctx.restore();
    });
  }

  function signalPosition(dir, cx, cy) {
    const geometry = getIntersectionGeometry(dom.canvas.width, dom.canvas.height);
    const nearCenterOffset = 3;

    if (dir === "N") return { x: cx - 24, y: geometry.centerCrossStartY - nearCenterOffset };
    if (dir === "S") return { x: cx + 24, y: geometry.centerCrossEndY + nearCenterOffset };
    if (dir === "W") return { x: geometry.centerCrossStartX - nearCenterOffset, y: cy + 24 };
    return { x: geometry.centerCrossEndX + nearCenterOffset, y: cy - 24 };
  }

  function drawCrosswalkSignals(w, h) {
    const dirs = getActiveDirections();
    const geometry = getIntersectionGeometry(w, h);
    const activeSignal = getActiveSignalGroup();

    dirs.forEach((dir) => {
      if (!state.config.crosswalks[dir]) {
        return;
      }

      const pos = crosswalkSignalPosition(dir, geometry);
      const isGreen = isCrosswalkGreen(dir, activeSignal);

      ctx.save();
      ctx.fillStyle = "#1f232a";
      ctx.fillRect(pos.x - 10, pos.y - 8, 20, 16);

      drawLamp(pos.x - 4, pos.y, "red", !isGreen);
      drawLamp(pos.x + 4, pos.y, "green", isGreen);
      ctx.restore();
    });
  }

  function crosswalkSignalPosition(dir, geometry) {
    const { centerX, centerY, halfRoad, crosswalk } = geometry;

    if (dir === "N") return { x: centerX + halfRoad + 18, y: crosswalk.N.start + 6 };
    if (dir === "S") return { x: centerX - halfRoad - 18, y: crosswalk.S.start + 6 };
    if (dir === "W") return { x: crosswalk.W.start + 6, y: centerY - halfRoad - 18 };
    return { x: crosswalk.E.start + 6, y: centerY + halfRoad + 18 };
  }

  function drawPedestrians(w, h) {
    const geometry = getIntersectionGeometry(w, h);

    state.sim.pedestrians.forEach((ped) => {
      const pos = pedestrianPosition(ped, geometry);
      ctx.save();
      ctx.fillStyle = "#ffb000";
      ctx.beginPath();
      ctx.arc(pos.x, pos.y - 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(pos.x - 1.5, pos.y - 1, 3, 6);
      ctx.restore();
    });
  }

  function drawLeftTurnLamp(x, y, on) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = on ? "#22c55e" : "#1f6a39";
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, -4);
    ctx.lineTo(0, -1.5);
    ctx.lineTo(4, -1.5);
    ctx.lineTo(4, 1.5);
    ctx.lineTo(0, 1.5);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function pedestrianPosition(ped, geometry) {
    const { centerX, centerY, halfRoad, crosswalk } = geometry;
    const progress = ped.reverse ? 1 - ped.progress : ped.progress;

    if (ped.crosswalkDir === "D1") {
      const span = halfRoad * 1.55;
      return {
        x: centerX - span + progress * (span * 2),
        y: centerY - span + progress * (span * 2)
      };
    }

    if (ped.crosswalkDir === "D2") {
      const span = halfRoad * 1.55;
      return {
        x: centerX + span - progress * (span * 2),
        y: centerY - span + progress * (span * 2)
      };
    }

    if (ped.crosswalkDir === "N" || ped.crosswalkDir === "S") {
      const x = centerX - halfRoad + 4 + progress * (halfRoad * 2 - 8);
      const y = (crosswalk[ped.crosswalkDir].start + crosswalk[ped.crosswalkDir].end) / 2;
      return { x, y };
    }

    const x = (crosswalk[ped.crosswalkDir].start + crosswalk[ped.crosswalkDir].end) / 2;
    const y = centerY - halfRoad + 4 + progress * (halfRoad * 2 - 8);
    return { x, y };
  }

  function drawLamp(x, y, color, on) {
    const baseColor = {
      red: "#742825",
      yellow: "#8a7a2a",
      green: "#1f6a39"
    };

    const activeColor = {
      red: "#d7463b",
      yellow: "#f3c84d",
      green: "#2ab45d"
    };

    ctx.fillStyle = on ? activeColor[color] : baseColor[color];
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function signalColorByDirection(direction, group) {
    return isDirectionGreen(direction, group) ? "green" : "red";
  }

  function drawVehicles(w, h) {
    const centerX = w / 2;
    const centerY = h / 2;
    const oneWayLaneCount = getOneWayLaneCount();

    getActiveDirections().forEach((dir) => {
      const laneQueues = state.sim.directionState[dir].laneQueues;

      laneQueues.forEach((laneQueue, laneIdx) => {
        laneQueue.forEach((car) => {
          const pos = carPosition(dir, car.progress, laneIdx, oneWayLaneCount, centerX, centerY);
          ctx.save();
          ctx.fillStyle = car.color;
          ctx.fillRect(pos.x, pos.y, carWidth(dir), carHeight(dir));
          ctx.restore();
        });
      });
    });
  }

  function drawTurningCars(w, h) {
    const geometry = getIntersectionGeometry(w, h);

    state.sim.turningCars.forEach((car) => {
      const p = pointOnQuadratic(car.start, car.control, car.end, car.progress);
      ctx.save();
      ctx.fillStyle = car.color;
      ctx.fillRect(p.x - car.width / 2, p.y - car.height / 2, car.width, car.height);
      ctx.restore();
    });
  }

  function drawExitingCars(w, h) {
    state.sim.exitingCars.forEach((car) => {
      const p = lerpPoint(car.start, car.end, car.progress);
      ctx.save();
      ctx.fillStyle = car.color;
      ctx.fillRect(p.x - car.width / 2, p.y - car.height / 2, car.width, car.height);
      ctx.restore();
    });
  }

  function lerpPoint(p0, p1, t) {
    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t
    };
  }

  function pointOnQuadratic(p0, p1, p2, t) {
    const oneMinus = 1 - t;
    return {
      x: oneMinus * oneMinus * p0.x + 2 * oneMinus * t * p1.x + t * t * p2.x,
      y: oneMinus * oneMinus * p0.y + 2 * oneMinus * t * p1.y + t * t * p2.y
    };
  }

  function drawLegend(w) {
    ctx.save();
    ctx.fillStyle = "rgba(16,24,36,0.72)";
    ctx.fillRect(14, 14, 270, 62);

    ctx.fillStyle = "#e9eef8";
    ctx.font = "12px Segoe UI";
    ctx.fillText(`신호 정책: ${SIGNAL_POLICIES[state.config.signalPolicyId].label}`, 24, 36);
    ctx.fillText(`1차선 제약: ${laneRuleLabel(state.config.laneRules[0])}`, 24, 56);
    ctx.fillText(`활성 방향: ${getActiveDirections().map(toDirectionLabel).join("/")}`, 24, 74);
    ctx.restore();
  }

  function carPosition(dir, progress, laneIndex, laneCount, cx, cy) {
    const laneCenter = laneCenterOffset(dir, laneIndex, laneCount);

    if (dir === "N") return { x: cx + laneCenter - carWidth(dir) / 2, y: cy - 220 + progress };
    if (dir === "S") return { x: cx + laneCenter - carWidth(dir) / 2, y: cy + 220 - progress };
    if (dir === "W") return { x: cx - 220 + progress, y: cy + laneCenter - carHeight(dir) / 2 };
    return { x: cx + 220 - progress, y: cy + laneCenter - carHeight(dir) / 2 };
  }

  function laneCenterOffset(dir, laneIndex, laneCount) {
    const centerFromEdge = (laneIndex + 0.5) * ROAD_LANE_WIDTH;

    // Lane 1 is nearest to center line (left-most in travel direction),
    // and larger lane numbers move outward while opposite flows stay parallel.
    if (dir === "N" || dir === "E") {
      return -centerFromEdge;
    }

    return centerFromEdge;
  }

  function carWidth(dir) {
    return dir === "N" || dir === "S" ? 10 : 12;
  }

  function carHeight(dir) {
    return dir === "N" || dir === "S" ? 12 : 10;
  }

  function applyGeometry() {
    const dirs = getActiveDirections();
    const geometry = currentGeometry();
    const oneWayLaneCount = getOneWayLaneCount();

    Object.keys(state.sim.directionState).forEach((dir) => {
      const dirState = state.sim.directionState[dir];
      if (!dirs.includes(dir)) {
        dirState.laneQueues = createEmptyLaneQueues(oneWayLaneCount);
      } else if (!Array.isArray(dirState.laneQueues) || dirState.laneQueues.length !== oneWayLaneCount) {
        dirState.laneQueues = resizeLaneQueues(dirState.laneQueues, oneWayLaneCount);
      }

      // stopLine is where cars wait on red, greenLine is where cars are considered passed.
      dirState.stopLine = progressAtStopLine(dir, geometry);
      dirState.greenLine = progressAtGreenLine(dir, geometry);
    });
  }

  function getIntersectionGeometry(w, h) {
    const centerX = w / 2;
    const centerY = h / 2;
    const halfRoad = ROAD_LANE_WIDTH * getOneWayLaneCount();
    const centerCrossStartY = centerY - halfRoad;
    const centerCrossEndY = centerY + halfRoad;
    const centerCrossStartX = centerX - halfRoad;
    const centerCrossEndX = centerX + halfRoad;

    const crosswalkDepth = 12;
    const crosswalkCenterGap = 8;
    const stopLineOffset = 8;

    const crosswalk = {
      N: {
        start: centerCrossStartY - crosswalkCenterGap - crosswalkDepth,
        end: centerCrossStartY - crosswalkCenterGap
      },
      S: {
        start: centerCrossEndY + crosswalkCenterGap,
        end: centerCrossEndY + crosswalkCenterGap + crosswalkDepth
      },
      W: {
        start: centerCrossStartX - crosswalkCenterGap - crosswalkDepth,
        end: centerCrossStartX - crosswalkCenterGap
      },
      E: {
        start: centerCrossEndX + crosswalkCenterGap,
        end: centerCrossEndX + crosswalkCenterGap + crosswalkDepth
      }
    };

    const stopLine = {
      N: crosswalk.N.start - stopLineOffset,
      S: crosswalk.S.end + stopLineOffset,
      W: crosswalk.W.start - stopLineOffset,
      E: crosswalk.E.end + stopLineOffset
    };

    return {
      centerX,
      centerY,
      halfRoad,
      centerCrossStartY,
      centerCrossEndY,
      centerCrossStartX,
      centerCrossEndX,
      crosswalk,
      stopLine
    };
  }

  function progressAtStopLine(dir, geometry) {
    const { centerX, centerY, stopLine } = geometry;

    if (dir === "N") {
      return stopLine.N - (centerY - 220) - carHeight("N");
    }
    if (dir === "S") {
      return centerY + 220 - stopLine.S;
    }
    if (dir === "W") {
      return stopLine.W - (centerX - 220) - carWidth("W");
    }
    return centerX + 220 - stopLine.E;
  }

  function progressAtGreenLine(dir, geometry) {
    const { centerX, centerY, halfRoad } = geometry;
    const passMargin = 10;

    if (dir === "N") {
      return centerY - halfRoad + passMargin - (centerY - 220) - carHeight("N");
    }
    if (dir === "S") {
      return centerY + 220 - (centerY + halfRoad - passMargin);
    }
    if (dir === "W") {
      return centerX - halfRoad + passMargin - (centerX - 220) - carWidth("W");
    }
    return centerX + 220 - (centerX + halfRoad - passMargin);
  }

  function pickMovementForLane(laneIndex) {
    const candidates = allowedMovementsForLane(laneIndex);
    if (candidates.length === 0) {
      return "straight";
    }

    return pickWeightedMovement(candidates);
  }

  function syncTurnProbabilityInputs() {
    dom.leftProbability.value = String(state.config.turnProbabilities.left);
    dom.straightProbability.value = String(state.config.turnProbabilities.straight);
    dom.rightProbability.value = String(state.config.turnProbabilities.right);
    updateTurnProbabilityHint();
  }

  function updateTurnProbabilitiesFromInputs() {
    const left = parseBoundedInt(dom.leftProbability.value, {
      min: 0,
      max: 100,
      fallback: state.config.turnProbabilities.left
    });
    const straight = parseBoundedInt(dom.straightProbability.value, {
      min: 0,
      max: 100,
      fallback: state.config.turnProbabilities.straight
    });
    const right = parseBoundedInt(dom.rightProbability.value, {
      min: 0,
      max: 100,
      fallback: state.config.turnProbabilities.right
    });

    state.config.turnProbabilities = { left, straight, right };
    syncTurnProbabilityInputs();
  }

  function updateTurnProbabilityHint() {
    const total =
      state.config.turnProbabilities.left
      + state.config.turnProbabilities.straight
      + state.config.turnProbabilities.right;

    dom.turnProbabilityHint.textContent =
      total === 0
        ? "합계가 0이면 허용된 진행 방향에서 균등 확률로 생성됩니다."
        : `현재 합계 ${total}% (허용된 진행 방향만 대상으로 비율 적용)`;
  }

  function pickWeightedMovement(candidates) {
    const weighted = candidates.map((movement) => ({
      movement,
      weight: state.config.turnProbabilities[movement] || 0
    }));

    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    if (totalWeight <= 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }

    const random = Math.random() * totalWeight;
    let cursor = 0;
    for (let i = 0; i < weighted.length; i += 1) {
      cursor += weighted[i].weight;
      if (random <= cursor) {
        return weighted[i].movement;
      }
    }

    return weighted[weighted.length - 1].movement;
  }

  function allowedMovementsForLane(laneIndex) {
    const rule = state.config.laneRules[laneIndex] || { left: false, straight: true, right: false };
    const availability = getLaneAvailability(laneIndex);
    const candidates = [];

    if (rule.left && availability.left) candidates.push("left");
    if (rule.straight && availability.straight) candidates.push("straight");
    if (rule.right && availability.right) candidates.push("right");

    return candidates;
  }

  function isMovementAllowedForLane(laneIndex, movement) {
    return allowedMovementsForLane(laneIndex).includes(movement);
  }

  function fallbackMovementForLane(laneIndex) {
    const allowed = allowedMovementsForLane(laneIndex);
    if (allowed.includes("straight")) {
      return "straight";
    }
    if (allowed.length > 0) {
      return allowed[0];
    }
    return "straight";
  }

  function isCrosswalkGreen(direction, signalGroup) {
    if (!state.config.crosswalks[direction]) {
      return false;
    }

    if (shouldSuppressConcurrentCrosswalkSignal(signalGroup)) {
      return false;
    }

    if (signalGroup && signalGroup.allCrosswalksGreen) {
      return true;
    }

    const vehicleDirection = getCrosswalkVehicleDirection(direction);
    return isMovementGreen(vehicleDirection, "straight", signalGroup);
  }

  function shouldSuppressConcurrentCrosswalkSignal(signalGroup) {
    if (!state.config.diagonalCrosswalkEnabled) {
      return false;
    }

    if (state.config.signalPolicyId !== SIGNAL_POLICIES.STRAIGHT_LEFT_SIMUL.id) {
      return false;
    }

    // Keep ALL_WALK unchanged and suppress only the concurrent vehicle+crosswalk phases.
    return Boolean(signalGroup && !signalGroup.allCrosswalksGreen);
  }

  function isRightTurnBlockedByPedestrians(fromDirection, signalGroup) {
    const toDirection = getTargetDirectionByTurn(fromDirection, "right");
    const conflictIncomingCrosswalkGreen = isCrosswalkGreen(fromDirection, signalGroup);
    const conflictOutgoingCrosswalkGreen = isCrosswalkGreen(toDirection, signalGroup);

    // Right turn is allowed only when BOTH related crosswalks are red.
    return conflictIncomingCrosswalkGreen || conflictOutgoingCrosswalkGreen;
  }

  function getCrosswalkVehicleDirection(crosswalkDirection) {
    const map = {
      N: "E",
      E: "S",
      S: "W",
      W: "N"
    };

    return map[crosswalkDirection] || crosswalkDirection;
  }

  function createTurningCar(fromDir, car) {
    const geometry = currentGeometry();
    const toDir = getTargetDirectionByTurn(fromDir, car.movement);
    const outboundLaneDir = oppositeDirection(toDir);
    const laneIndex = Math.min(car.laneIndex, getOneWayLaneCount() - 1);
    const start = entryPointNearCenter(fromDir, laneIndex, geometry);
    const targetLaneIndex = mapTurnTargetLaneIndex(car.movement, outboundLaneDir, laneIndex);
    const end = exitPointFromCenter(outboundLaneDir, targetLaneIndex, geometry);
    const control = turnControlPointByLane(fromDir, toDir, start, end);

    return {
      color: car.color,
      width: carWidth(fromDir),
      height: carHeight(fromDir),
      progress: 0,
      speed: 0.08,
      start,
      end,
      control
    };
  }

  function createExitingCar(fromDir, car) {
    const geometry = currentGeometry();
    const laneIndex = Math.min(car.laneIndex, getOneWayLaneCount() - 1);
    const start = entryPointNearCenter(fromDir, laneIndex, geometry);
    const end = exitPointFromCenter(fromDir, laneIndex, geometry);

    return {
      color: car.color,
      width: carWidth(fromDir),
      height: carHeight(fromDir),
      progress: 0,
      speed: 0.055,
      start,
      end
    };
  }

  function mapTurnTargetLaneIndex(movement, outboundLaneDir, laneIndex) {
    // New lane definition: keep lane ordinal N when merging to turned stream.
    // Example: N->S lane N right-turns into E->W lane N.
    // Example: N->S lane N left-turns into W->E lane N.
    return Math.max(0, Math.min(getOneWayLaneCount() - 1, laneIndex));
  }

  function oppositeDirection(dir) {
    const reverse = { N: "S", S: "N", E: "W", W: "E" };
    return reverse[dir] || dir;
  }

  function turnControlPointByLane(fromDir, toDir, start, end) {
    const inbound = inboundDirectionVector(fromDir);
    const outbound = outboundDirectionVector(toDir);

    // Intersection of lane-aligned tangents: L1(start + t*inbound), L2(end - s*outbound)
    const control = { x: start.x, y: start.y };

    if (inbound.x === 0) {
      control.x = start.x;
      control.y = end.y;
    } else {
      control.x = end.x;
      control.y = start.y;
    }

    // Small nudge in outbound direction avoids sharp corner artifacts for tight turns.
    control.x -= outbound.x * 2;
    control.y -= outbound.y * 2;
    return control;
  }

  function inboundDirectionVector(dir) {
    if (dir === "N") return { x: 0, y: 1 };
    if (dir === "S") return { x: 0, y: -1 };
    if (dir === "W") return { x: 1, y: 0 };
    return { x: -1, y: 0 };
  }

  function outboundDirectionVector(dir) {
    if (dir === "N") return { x: 0, y: -1 };
    if (dir === "S") return { x: 0, y: 1 };
    if (dir === "W") return { x: -1, y: 0 };
    return { x: 1, y: 0 };
  }

  function getTargetDirectionByTurn(fromDir, movement) {
    const map = {
      N: { left: "E", right: "W" },
      S: { left: "W", right: "E" },
      W: { left: "N", right: "S" },
      E: { left: "S", right: "N" }
    };

    return map[fromDir][movement];
  }

  function entryPointNearCenter(dir, laneIndex, geometry) {
    const { centerX, centerY, halfRoad } = geometry;
    const laneCenter = laneCenterOffset(dir, laneIndex, getOneWayLaneCount());

    if (dir === "N") return { x: centerX + laneCenter, y: centerY - halfRoad + 8 };
    if (dir === "S") return { x: centerX + laneCenter, y: centerY + halfRoad - 8 };
    if (dir === "W") return { x: centerX - halfRoad + 8, y: centerY + laneCenter };
    return { x: centerX + halfRoad - 8, y: centerY + laneCenter };
  }

  function exitPointFromCenter(dir, laneIndex, geometry) {
    const { centerX, centerY, halfRoad } = geometry;
    const laneCenter = laneCenterOffset(dir, laneIndex, getOneWayLaneCount());
    const out = halfRoad + 58;

    // Stream-direction mapping:
    // N: north->south, S: south->north, W: west->east, E: east->west.
    if (dir === "N") return { x: centerX + laneCenter, y: centerY + out };
    if (dir === "S") return { x: centerX + laneCenter, y: centerY - out };
    if (dir === "W") return { x: centerX + out, y: centerY + laneCenter };
    return { x: centerX - out, y: centerY + laneCenter };
  }
  function createEmptyLaneQueues(laneCount) {
    return Array.from({ length: laneCount }, () => []);
  }

  function resizeLaneQueues(currentLaneQueues, laneCount) {
    const resized = createEmptyLaneQueues(laneCount);
    if (!Array.isArray(currentLaneQueues)) {
      return resized;
    }

    for (let i = 0; i < laneCount; i += 1) {
      if (Array.isArray(currentLaneQueues[i])) {
        resized[i] = currentLaneQueues[i];
      }
    }

    return resized;
  }

  function getOneWayLaneCount() {
    return parseBoundedInt(state.config.laneCount, {
      min: MIN_LANE_COUNT,
      max: MAX_LANE_COUNT,
      fallback: 1
    });
  }

  function getActiveDirections() {
    return INTERSECTION_TYPES[state.config.intersectionTypeId].directions;
  }

  function currentGeometry() {
    return getIntersectionGeometry(dom.canvas.width, dom.canvas.height);
  }

  function getActiveSignalGroup() {
    return getActiveSignalInfo().phase;
  }

  function getActiveSignalInfo() {
    const policy = SIGNAL_POLICIES[state.config.signalPolicyId];
    const totalCycleMs = policy.phases.reduce(
      (sum, phase) => sum + getPhaseDurationMs(policy.id, phase.id),
      0
    );
    const inCycle = state.sim.elapsedMs % totalCycleMs;

    let cursor = 0;
    for (let i = 0; i < policy.phases.length; i += 1) {
      const phaseMs = getPhaseDurationMs(policy.id, policy.phases[i].id);
      cursor += phaseMs;
      if (inCycle < cursor) {
        if (policy.phases[i].allCrosswalksGreen && !state.config.diagonalCrosswalkEnabled) {
          return findNextNonDiagonalPhaseInfo(policy, i);
        }

        return {
          phase: policy.phases[i],
          remainingMs: cursor - inCycle
        };
      }
    }

    return {
      phase: policy.phases[0],
      remainingMs: getPhaseDurationMs(policy.id, policy.phases[0].id)
    };
  }

  function findNextNonDiagonalPhase(policy, startIndex) {
    return findNextNonDiagonalPhaseInfo(policy, startIndex).phase;
  }

  function findNextNonDiagonalPhaseInfo(policy, startIndex) {
    for (let offset = 1; offset < policy.phases.length; offset += 1) {
      const phase = policy.phases[(startIndex + offset) % policy.phases.length];
      if (!phase.allCrosswalksGreen) {
        return {
          phase,
          remainingMs: getPhaseDurationMs(policy.id, phase.id)
        };
      }
    }

    return {
      phase: policy.phases[0],
      remainingMs: getPhaseDurationMs(policy.id, policy.phases[0].id)
    };
  }

  function getPhaseDurationSec(policyId, phaseId) {
    const policy = SIGNAL_POLICIES[policyId];
    if (!policy) {
      return MIN_PHASE_DURATION_SEC;
    }

    const phase = findPolicyPhase(policy, phaseId);
    const fallback = phase ? phase.duration : MIN_PHASE_DURATION_SEC;
    const durationKey = getPhaseDurationKey(policyId, phaseId);
    const configured = state.config.phaseDurations[policyId] && state.config.phaseDurations[policyId][durationKey];

    if (!Number.isFinite(configured)) {
      return fallback;
    }

    return parseBoundedInt(configured, {
      min: MIN_PHASE_DURATION_SEC,
      max: MAX_PHASE_DURATION_SEC,
      fallback
    });
  }

  function getPhaseDurationMs(policyId, phaseId) {
    return getPhaseDurationSec(policyId, phaseId) * 1000;
  }

  function getPhaseDurationKey(policyId, phaseId) {
    if (
      policyId === SIGNAL_POLICIES.STRAIGHT_LEFT_SIMUL.id
      && STRAIGHT_LEFT_PHASE_IDS.includes(phaseId)
    ) {
      return UNIFIED_STRAIGHT_LEFT_DURATION_KEY;
    }

    return phaseId;
  }

  function getPhaseDurationLabel(policyId, phaseId) {
    const durationKey = getPhaseDurationKey(policyId, phaseId);
    if (durationKey === UNIFIED_STRAIGHT_LEFT_DURATION_KEY) {
      return "직진/좌회전 (4방향 통합)";
    }

    const policy = SIGNAL_POLICIES[policyId];
    const phase = findPolicyPhase(policy, phaseId);
    return phase ? phaseLabel(phase) : phaseId;
  }

  function getPhaseDurationSummaryItems(policy) {
    const seenKeys = new Set();
    const items = [];

    policy.phases.forEach((phase) => {
      const key = getPhaseDurationKey(policy.id, phase.id);
      if (seenKeys.has(key)) {
        return;
      }

      seenKeys.add(key);
      items.push({
        label: getPhaseDurationLabel(policy.id, phase.id),
        seconds: getPhaseDurationSec(policy.id, phase.id)
      });
    });

    return items;
  }

  function requiredSignalMsForVehicleEntry(movement) {
    return MIN_SIGNAL_MS_TO_ENTER.vehicle[movement] || MIN_SIGNAL_MS_TO_ENTER.vehicle.straight;
  }

  function isMovementYellow(movement, movementAllowed, allStop, remainingMs) {
    if (!movementAllowed || allStop) {
      return false;
    }

    return remainingMs < requiredSignalMsForVehicleEntry(movement);
  }

  function requiredSignalMsForPedestrianEntry(crosswalkDir) {
    if (isDiagonalCrosswalkDir(crosswalkDir)) {
      return Math.max(MIN_SIGNAL_MS_TO_ENTER.diagonalPedestrian, 3000);
    }

    return Math.max(MIN_SIGNAL_MS_TO_ENTER.pedestrian, 2200);
  }

  function randomPedestrianSpeed(isDiagonal) {
    const speedRange = isDiagonal ? PEDESTRIAN_SPEED.diagonal : PEDESTRIAN_SPEED.straight;
    return speedRange.min + Math.random() * (speedRange.max - speedRange.min);
  }

  function crossingTimeMsForSpeed(speed) {
    const safeSpeed = Math.max(0.0001, speed);
    return Math.ceil(1 / safeSpeed) * TICK_MS;
  }

  function isMovementBlockedByCrossingPedestrians(fromDirection, movement) {
    if (hasPedestriansOnCrosswalk(fromDirection)) {
      return true;
    }

    if (hasDiagonalPedestriansCrossing()) {
      return true;
    }

    if (movement === "right") {
      const toDirection = getTargetDirectionByTurn(fromDirection, "right");
      return hasPedestriansOnCrosswalk(toDirection);
    }

    return false;
  }

  function hasPedestriansOnCrosswalk(crosswalkDir) {
    return state.sim.pedestrians.some((ped) => ped.crosswalkDir === crosswalkDir);
  }

  function hasDiagonalPedestriansCrossing() {
    return state.sim.pedestrians.some((ped) => isDiagonalCrosswalkDir(ped.crosswalkDir));
  }

  function isDirectionGreen(direction, phase) {
    return isMovementGreen(direction, "straight", phase) || isMovementGreen(direction, "left", phase);
  }

  function isMovementGreen(direction, movement, phase) {
    if (!phase || !phase.allowed) {
      return false;
    }

    const allowedMovements = phase.allowed[direction] || [];
    return allowedMovements.includes(movement);
  }

  function speedForLaneConstraint(laneIndex) {
    const laneRule = state.config.laneRules[laneIndex] || state.config.laneRules[0];
    return speedForRule(laneRule);
  }

  function parseBoundedInt(value, options) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return options.fallback;
    }

    return Math.max(options.min, Math.min(options.max, Math.floor(parsed)));
  }

  function isDiagonalCrosswalkDir(crosswalkDir) {
    return DIAGONAL_CROSSWALK_DIRS.includes(crosswalkDir);
  }

  function findPolicyPhase(policy, phaseId) {
    if (!policy) {
      return null;
    }

    return policy.phases.find((candidate) => candidate.id === phaseId) || null;
  }

  function speedForRule(rule) {
    const hasLeft = rule.left;
    const hasStraight = rule.straight;
    const hasRight = rule.right;

    if (hasLeft && !hasStraight && !hasRight) return 3.9;
    if (hasRight && !hasStraight && !hasLeft) return 4.2;
    if (hasStraight && hasLeft && !hasRight) return 4.8;
    if (hasStraight && hasRight && !hasLeft) return 5;
    if (hasStraight && hasLeft && hasRight) return 4.6;
    if (hasStraight && !hasLeft && !hasRight) return 5.2;
    return 4.3;
  }

  function laneRuleLabel(rule) {
    const tokens = [];

    if (rule.straight) tokens.push("직진");
    if (rule.left) tokens.push("좌회전");
    if (rule.right) tokens.push("우회전");

    return tokens.length > 0 ? tokens.join("+") : "없음";
  }

  function colorByDirection(dir) {
    const map = {
      N: "#6bd4ff",
      E: "#ffb86f",
      S: "#94f1a7",
      W: "#f7a8c7"
    };
    return map[dir] || "#d8e0ff";
  }

  function totalQueueCount() {
    return getActiveDirections().reduce((sum, dir) => {
      const laneQueues = state.sim.directionState[dir].laneQueues;
      return sum + laneQueues.reduce((laneSum, laneQueue) => laneSum + laneQueue.length, 0);
    }, 0);
  }

  function toDirectionLabel(dir) {
    const map = { N: "북", E: "동", S: "남", W: "서" };
    return map[dir] || dir;
  }

  function statusLabel(status) {
    const labels = {
      running: "실행 중",
      paused: "일시정지",
      stopped: "정지"
    };

    return labels[status] || "정지";
  }
})();
