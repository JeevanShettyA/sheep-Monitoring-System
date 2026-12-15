# Dataset Limitations, Boundary Conditions & Research Roadmap

## 1. Physical Limitations of Neck-Mounted Wearable IMUs
A single collar-mounted sensor enclosure cannot observe the entire kinematic state of a quadrupedal animal. Precision livestock research requires explicit transparency regarding what can and cannot be identified.

---

## 2. Exhaustive Analysis of High-Risk Classification Pairs

### 2.1 Grazing versus Rumination
- **Kinematic Overlap:** Both behaviours involve repetitive cyclic mastication movements ($1.0\text{--}2.5\text{ Hz}$).
- **The Differentiator:** 
  - *Grazing:* Occurs with the neck depressed below the horizontal spine plane ($\theta_{pitch} < -25^\circ$). Mastication is combined with intermittent stepping forward jerks and head sweep angular velocities ($|\omega_z| > 0.4\text{ rad/s}$).
  - *Rumination:* Occurs primarily while stationary (**LYING + RUMINATING** or **STANDING + RUMINATING**). The neck is held in an elevated or horizontal neutral posture ($\theta_{pitch} \in [-15^\circ, +15^\circ]$). Forward stepping acceleration is absent.
- **Collar Limitation:** When sheep graze while stationary in tall lush grass, or ruminate while casually sniffing the ground, neck pitch overlap can induce classification errors ($8\text{--}14\%$). Ground-truth video confirmation is essential.

### 2.2 Standing versus Lying
- **Kinematic Overlap:** Both states exhibit near-zero dynamic acceleration ($SMA_{dyn} < 0.4\text{ m/s}^2$).
- **The Differentiator:** The static gravity vector direction. In sternal and lateral recumbency, the animal's neck rests against the pasture or shoulder, inducing a characteristic roll angle tilt ($|\phi_{roll}| > 35^\circ$), whereas standing produces a vertical upright roll profile ($|\phi_{roll}| < 20^\circ$).
- **Collar Limitation:** If a collar is fitted loosely, azimuthal rotation around the neck can cause a standing sheep to register an artificial roll angle, mimicking lying recumbency.

### 2.3 Walking versus Running
- **Kinematic Overlap:** Both constitute forward locomotion.
- **The Differentiator:** 
  - *Walking:* Gait dominant frequency $f_{walk} \approx 1.2\text{--}1.8\text{ Hz}$; dynamic Signal Magnitude Area $SMA_{acc} \in [0.4, 1.2]\text{ m/s}^2$.
  - *Running:* High-impact bounding; dominant frequency $f_{run} > 2.8\text{ Hz}$; dynamic $SMA_{acc} > 3.0\text{ m/s}^2$.
- **Collar Limitation:** Fast walking downhill can mimic low-speed trotting/running.

### 2.4 Scratching versus Head Shaking
- **Kinematic Overlap:** Both are short, high-energy, high-frequency transient comfort events.
- **The Differentiator:**
  - *Head Shaking:* Symmetrical, high-velocity bilateral torsional oscillation around the longitudinal cervical axis ($\omega_y$ and $\omega_z > 5.0\text{ rad/s}$).
  - *Scratching:* Asymmetrical lateral vibration driven by rapid strokes from a rear hoof; high-frequency unilateral acceleration tremor on the $+X$ axis ($5.0\text{--}9.0\text{ Hz}$) lasting $3\text{--}15\text{ s}$.

### 2.5 Drinking versus Sniffing Vegetation
- **Kinematic Overlap:** Both occur with the head lowered toward the ground ($\theta_{pitch} < -20^\circ$).
- **The Differentiator:** 
  - *Drinking:* Head remains extraordinarily still at a water trough with near-zero rotational angular velocity ($|\omega| < 0.08\text{ rad/s}$).
  - *Sniffing:* Exploratory active scanning with continuous lateral yaw head sweeps.
- **Collar Limitation:** A sheep staring into a water trough without swallowing is kinematically indistinguishable from an alert lowered head.

---

## 3. Behaviours Not Reliably Detectable by Neck Collar Alone

The following 10 behaviours from the 60-class taxonomy **cannot** be reliably diagnosed using an ICM-20948 neck collar alone:

1. **Urination & Defecation:** These elimination events are performed while standing or slow walking; the pelvic and tail movements do not propagate biomechanically to a neck collar.
2. **Ear Flicking:** Pinnae mass is too small to overcome the inertia of the $142\text{ g}$ collar enclosure.
3. **Vocalisation (Bleating):** Neck muscular expansion during vocalisation is attenuated by thick fleece; acoustic microphones are mandatory for call detection.
4. **Social Approaches & Nose-to-Nose Contact:** Kinematically identical to regular walking or standing; requires spatial proximity logging (BLE rssi ranging / Ultra-Wideband / Computer Vision).
5. **Tail Wagging:** Localized strictly to the caudal anatomy.
6. **Self-Licking vs Self-Grooming:** Indistinguishable without computer vision resolution of oral contact.
7. **Sniffing Conspecific vs Sniffing Pasture:** Identical head posture; requires spatial context.

---

## 4. Methodological Roadmap for Future Iterations

1. **Collar Rotational Invariance:**
   Deploy principal component analysis (PCA) on the low-frequency static gravity vector every 60 seconds to dynamically estimate the true vertical axis, neutralizing physical collar rotation over multi-week deployments.
2. **Multi-Sensor Fusion (Acoustic + Pressure):**
   Incorporate a throat contact acoustic microphone or sub-mandibular piezoelectric strain gauge to record sound waves of cud chewing ($3\text{--}6\text{ kHz}$) and rumination bolus regurgitation clicks.
3. **GNSS / Ultra-Wideband (UWB) Spatial Integration:**
   Fuse collar kinematics with centimetre-accurate RTK-GPS or UWB tags to map social flock cohesion, grazing trajectories, and paddock shelter utilization.

