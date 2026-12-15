# Video Annotation Protocol & Observer Guidelines
## BORIS Software Integration, Multi-Dimensional Labeling & Quality Assurance

### 1. Annotation Software Environment
- **Platform:** BORIS (Behavioral Observation Research Interactive Software) v8.x  
  *Official Repository:* [https://www.boris.unito.it/](https://www.boris.unito.it/)
- **Project Configuration:** Project file `kuristra_ethology_template.boris` configured with multi-dimensional states:
  - Subject ID: Unique animal ear-tag (e.g. `SHEEP001`)
  - Observation Channel 1: Posture (State event: start and stop)
  - Observation Channel 2: Primary Behaviour (State event: start and stop)
  - Observation Channel 3: Secondary Events (Point event / Transient duration)

---

### 2. Annotation Confidence Scoring
Every marked event is qualified with an explicit observer confidence level:

- **HIGH (Confidence = 1.0):** Behaviour and posture are clearly visible and unobstructed from both Camera A and Camera B. Lighting and focus are crisp.
- **MEDIUM (Confidence = 0.7):** Behaviour is reasonably identifiable but partially obscured by another sheep, vegetation, or distant focal length.
- **LOW (Confidence = 0.3):** Animal is significantly occluded or rapid transitions make unambiguous demarcation uncertain.
- **UNKNOWN (Confidence = 0.0):** Animal is out of frame or completely obscured behind shelter/trough.

> [!CRITICAL]
> For supervised machine learning model training and testing, **only annotations with HIGH confidence are included in the primary benchmark splits**. MEDIUM confidence annotations are retained in the master database for semi-supervised evaluation.

---

### 3. The 90% Dominance Purity Rule for Supervised Windows

In temporal window segmentation ($W = 5.0\text{ s}, 7.0\text{ s}, 10.0\text{ s}$; stride $S = 1.0\text{ s}$):
- A window $[t, t + W]$ is assigned class $C_k$ **if and only if** class $C_k$ is continuously observed for $\ge 90\%$ of window duration $W$.
- *Example for $W = 7.0\text{ s}$:* The sheep must continuously execute the target behaviour for $\ge 6.30\text{ seconds}$.
- *Mixed and Transition Windows:* If a window contains $3.5\text{ s}$ of STANDING followed by $3.5\text{ s}$ of WALKING, it is strictly flagged as **TRANSITION_MIXED** and excluded from single-label supervised training. It is preserved in `PROCESSED_DATA/windows/transitional_windows.parquet` for boundary evaluation.

---

### 4. Inter-Observer Reliability Protocol (Cohen's Kappa)
- **Protocol:** Two independent certified ethologists independently code a randomly sampled $20\%$ temporal slice of all dual-camera recordings.
- **Metric:** Cohen's Kappa statistic calculated across second-by-second discretized states:
  $$\kappa = \frac{P_o - P_e}{1 - P_e}$$
- **Thresholds:**
  - $\kappa \ge 0.85$: Excellent agreement. Labels committed to master dataset.
  - $0.70 \le \kappa < 0.85$: Substantial agreement. Disputed intervals reviewed jointly with senior livestock ethologist to reach consensus.
  - $\kappa < 0.70$: Unacceptable. Observer re-training and re-annotation of entire session required.
