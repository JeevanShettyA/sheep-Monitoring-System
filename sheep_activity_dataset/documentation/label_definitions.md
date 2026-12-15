# Comprehensive Sheep Behaviour Taxonomy & Scientific Label Definitions

## 1. Overview and Ethological Foundations
This document provides formal scientific definitions for sheep (*Ovis aries*) behaviours observed during field trials using collar-mounted inertial measurement units.

The taxonomy spans **60 observed behavioural categories** grouped into **7 functional ethological domains**. 

> [!IMPORTANT]
> The 60 categories represent observational ground-truth recorded from video, **not** guaranteed detectable classes for a neck-mounted IMU. An IMU collar alone cannot reliably distinguish between certain subtle head movements (such as sniffing vegetation versus investigating feed). Ethological observations are mapped into a structured multi-dimensional taxonomy to prevent classifier corruption.

---

## 2. Multi-Dimensional Hierarchy Architecture

Every temporal interval $t \in [t_{start}, t_{end}]$ is assigned:
1. **Posture (Kinematic Bodily State):** Mechanical alignment of the torso and limbs relative to gravity.
2. **Primary Behaviour (Dominant Action):** Sustained behavioural state lasting $> 3.0\text{ seconds}$.
3. **Secondary Events (Discrete Transient Actions):** Sub-second to 5-second transient impulses superimposed over the primary behaviour (e.g. head shake during grazing).

---

## 3. The 60 Ethological Observation Categories

### Category A: Locomotion
1. **Walking:** Regular, rhythmic 4-beat locomotion gait; cyclic forward body displacement ($1.0\text{--}2.0\text{ Hz}$).
2. **Running:** High-cadence bounding gait ($> 2.5\text{ Hz}$); elevated dynamic acceleration magnitude ($> 12\text{ m/s}^2$).
3. **Fast Walking:** Accelerated walking gait without airborne flight phase; cadence intermediate between walking and running.
4. **Jumping:** Abrupt vertical displacement with all four hooves leaving the pasture simultaneously.
5. **Hopping:** Irregular asymmetric jumping over obstacles or depressions in ground.
6. **Moving Uphill:** Locomotion against terrain incline; sustained positive neck pitch offset relative to flat ground.
7. **Moving Downhill:** Locomotion descending slope; sustained negative neck pitch offset.
8. **Turning while Walking:** Locomotion accompanied by continuous yaw angular velocity ($|\omega_z| > 0.8\text{ rad/s}$).
9. **Following another Sheep:** Directional tandem locomotion maintaining fixed inter-animal spacing ($1\text{--}3\text{ m}$).
10. **Flock Movement:** Coordinated multi-animal transit across paddocks or through raceways.

### Category B: Posture and Resting
11. **Standing:** Upright support on all four hooves; negligible whole-body displacement; static gravity vector aligned with vertical axis.
12. **Lying:** Sternal or lateral body recumbency on ground; limbs folded under body or extended; characteristic lateral collar roll tilt ($> 30^\circ$).
13. **Sitting / Folded Resting:** Transitional resting posture on rear quarters prior to full sternal drop.
14. **Standing while Resting:** Quiescent upright posture with lowered muscle tone; head neutral or slightly drooped.
15. **Lying while Resting:** Complete muscular relaxation in recumbency without masticatory motion.
16. **Standing Up Transition:** Biomechanical transition sequence (sternal recumbency $\rightarrow$ rear leg extension $\rightarrow$ front leg rise); duration $1.5\text{--}3.5\text{ s}$.
17. **Lying Down Transition:** Biomechanical sequence (front leg collapse $\rightarrow$ sternal contact $\rightarrow$ rear fold); duration $1.5\text{--}3.0\text{ s}$.
18. **Changing Resting Position:** Shifting from sternal to lateral recumbency or turning 180° while remaining on ground.
19. **Alert Standing:** Rigid upright posture with head held maximally erect ($\theta_{pitch} > +25^\circ$), ears pointed toward sensory stimulus.
20. **Sleeping-like Resting Posture:** Deep resting with head tucked against flank or rested flat on ground; near-zero kinematic variance.

### Category C: Feeding and Ingestive Behaviour
21. **Grazing:** Biting and tearing ground pasture; head depressed below shoulder level ($\theta_{pitch} < -25^\circ$); cyclical head sweep and bite tremors ($2.0\text{--}4.5\text{ Hz}$).
22. **Trough Feeding:** Ingestion from elevated artificial feed troughs; head held horizontal or slightly lowered ($\theta_{pitch} \in [-15^\circ, +10^\circ]$).
23. **Eating Hay:** Pulling and masticating dried forage from racks or ground bales; repetitive tug-and-chew cycles.
24. **Eating Supplied Concentrate Feed:** High-frequency licking/scooping of grain or pelleted rations.
25. **Chewing:** Active oral mastication without active biting or foraging motions.
26. **Rumination:** Cyclic mastication of regurgitated cud boluses; stereotyped rhythm (45–70 chews/min; $0.8\text{--}1.2\text{ Hz}$) occurring in sustained bouts ($> 45\text{ s}$) interspersed with $3\text{--}6\text{ s}$ swallowing/regurgitation pauses.
27. **Drinking Water:** Head stationary lowered into water trough/stream; swallowing rhythm with near-zero lateral rotational movement.
28. **Sniffing Vegetation:** Exploratory olfactory sampling without bite excision; slow controlled head sweep.
29. **Investigating Food:** Visual and olfactory assessment of newly offered feed items.
30. **Selecting Vegetation:** Selective sorting between plant species or unpalatable weeds before biting.

### Category D: Grooming and Comfort
31. **Scratching with Hind Leg:** Hind leg raised to scratch head, neck, or jaw; high-frequency asymmetric lateral collar vibration ($4.0\text{--}8.0\text{ Hz}$).
32. **Rubbing against Objects:** Neck or flank pressed and oscillated against fence posts, trees, or walls.
33. **Self-Licking:** Tongue grooming of accessible shoulder, flank, or fleece areas.
34. **Self-Grooming:** Nibbling at fleece to remove debris, seeds, or external parasites.
35. **Head Shaking:** High-amplitude, high-velocity bilateral torsional head oscillation ($|\omega_z| > 6.0\text{ rad/s}$); duration $0.3\text{--}1.2\text{ s}$.
36. **Ear Flicking:** Rapid twitch of one or both pinnae; sub-second duration; rarely propagated to neck collar mass.
37. **Body Shaking:** Full-body torsional shaking starting at head and propagating caudally to tail; high-energy burst ($> 20\text{ m/s}^2$).
38. **Tail Movement:** Rapid bilateral tail wagging (often associated with suckling or fly harassment).

### Category E: Social Behaviour
39. **Social Approach:** Intentional walking trajectory directed toward a conspecific.
40. **Nose-to-Nose Interaction:** Mutual nasal sniffing and tactile greeting between two sheep.
41. **Sniffing another Sheep:** Anogenital or flank olfactory inspection of a pen-mate.
42. **Following another Sheep:** Active tracking of another sheep's movement.
43. **Flock Gathering:** Aggregation into compact cohesive group in response to perceived threats or herding.
44. **Head Butting:** Vigorous forehead-to-forehead collision between two individuals; acute deceleration shock wave ($> 40\text{ m/s}^2$).
45. **Fighting:** Repeated bouts of backing up, charging, and head butting.
46. **Playful Interaction:** Running, gambolling, and mock charges observed primarily in juvenile lambs.
47. **Mother-Lamb Interaction:** Low-pitched bleating, grooming, and nursing positioning.
48. **Suckling:** Lamb nursing from ewe's udder; ewe standing stationary while lamb performs upward udder butts.

### Category F: Reproductive and Maternal Behaviour
49. **Mating-related Behaviour:** Ram flehmen response, nudging, and low-stretch courtship postures.
50. **Mounting:** Male mounting female (or homosexual mounting in juvenile cohorts).
51. **Maternal Interaction:** Ewe vocalising and establishing olfactory bonding with newborn.
52. **Lambing-related Activity:** Restlessness, pawing ground, abdominal straining, and delivery.
53. **Post-Lambing Maternal Behaviour:** Vigorous licking of newborn lamb, placental ingestion.

### Category G: Elimination and Other Behaviours
54. **Urination:** Static posture with slightly arched spine and parted hind limbs; duration $4\text{--}9\text{ s}$.
55. **Defecation:** Standing or walking posture accompanied by slight tail elevation.
56. **Alert Scanning:** High-head elevation with continuous slow rotational scanning of horizon.
57. **Startle Response:** Instantaneous explosive muscular contraction; sudden jump or flight initiation ($\Delta t < 150\text{ ms}$).
58. **Escape or Flight Response:** Rapid directional running away from stimulus.
59. **Vocalisation-associated Movement:** Neck extension and mandible vibration occurring during loud distress or contact bleating.
60. **Unclassified Behaviour:** Movement obscured from video or failing criteria for standard classes.

---

## 4. Ethological Detectability Matrix for Neck-Mounted ICM-20948

```
+----------------------------------------------------------------------------------------------------+
|                      NECK COLLAR ICM-20948 ETHOLOGICAL DETECTABILITY MATRIX                        |
+----------------------------------------------------------------------------------------------------+
| TIER 1: HIGHLY DETECTABLE (Primary Classifier Classes)                                             |
| Reliable classification using 32 Hz Accel + Gyro features & 7-second sliding windows               |
|   • WALKING                 • LYING                                                                |
|   • RUNNING                 • GRAZING                                                              |
|   • STANDING                • RUMINATING (differentiated by jaw tremor & posture)                  |
|   • HEAD_SHAKING (Event)    • SCRATCHING (Event-based burst detection)                             |
+----------------------------------------------------------------------------------------------------+
| TIER 2: DETECTABLE WITH SPECIALIZED EVENT DETECTORS / LONG WINDOWS                                 |
| Detectable when combining posture state, duration thresholds, and multi-sensor fusion              |
|   • TROUGH_FEEDING (differentiated from grazing by pitch angle: horizontal vs steep downward)       |
|   • STAND-TO-LIE / LIE-TO-STAND (transitional kinetic signatures)                                  |
|   • BODY_SHAKING (extreme energy burst > 20 m/s²)                                                  |
|   • HEAD_BUTTING (high-g deceleration shock pulse)                                                 |
|   • DRINKING (sustained static lowered posture with zero lateral search sweep)                     |
+----------------------------------------------------------------------------------------------------+
| TIER 3: NOT RELIABLY DETECTABLE BY NECK IMU ALONE (Requires Video / Secondary Modalities)          |
| Kinematically ambiguous or sub-threshold relative to collar mass                                   |
|   • SNIFFING VEGETATION vs INVESTIGATING FOOD (Identical head posture and minimal motion)          |
|   • DEFECATION / URINATION (Occurs during ordinary standing or walking; collar invariant)           |
|   • NOSE-TO-NOSE / SOCIAL APPROACH (Requires proximity sensors, GPS, or computer vision)          |
|   • EAR FLICKING (Collar inertia filters out micro-pinnae twitching)                               |
|   • VOCALISATION (Requires audio microphone / acoustic sensor)                                     |
+----------------------------------------------------------------------------------------------------+
```
