# Animal-Independent Dataset Splits

Partitioned using strict `GroupShuffleSplit` on `sheep_id`:
- `train/`: 70% of unique animal cohorts.
- `validation/`: 15% of unique animal cohorts (hyperparameter tuning).
- `test/`: 15% of unique animal cohorts (final unseen generalization benchmark).

**Mathematical Guarantee:**
$$\text{Sheep}(\mathcal{D}_{train}) \cap \text{Sheep}(\mathcal{D}_{val}) = \emptyset, \quad \text{Sheep}(\mathcal{D}_{train}) \cap \text{Sheep}(\mathcal{D}_{test}) = \emptyset$$

Zero sample leakage or window overlap between splits.

