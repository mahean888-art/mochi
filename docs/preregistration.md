# Mochi pre-registration

Mahean (M27). Written on 8 December 2026, updated on 8 and 9 December 2026. This copy was added to the repository with the analysis, after the first 13 participants had finished. The text is unchanged.

## Status

No participant has played. This plan is written before any data exist.

- **Design:** frozen on 8 December 2026 as engine version 2.3.0. Tests in the repository pin the genes, the drawing, the loop settings and the scheduler.
- **Ethics:** the Minerva University IRB has approved the protocol. The second visit described below opens only after the IRB approves an amendment for it.
- **Pilot:** three people play under codes that start with TEST. Pilot records are stored apart and are not analysed.
- **People:** researcher Mahean (M27), Minerva University. Advisor and Primary Investigator, Prof. Engin Volkan.
- **Code:** repository `mochi`, tag `design-freeze-2.3.0`.

## Questions and hypotheses

The study asks three things: which features of a machine's form people choose, whether what one person settles on holds for other people, and whether trust and warmth come along when machines are selected only for being wanted at home.

|  | Hypothesis | Prediction |
| --- | --- | --- |
| H1 | Picks follow features. A preference model fitted on some participants predicts the picks of participants it has not seen. | Accuracy above 50% for each question, with 60% as the target. |
| H2 | Baby-schema features are chosen under "Which would you rather have at home?" | Positive weights for eye size, low-set eyes and head roundness. A negative weight for body size. |
| H3 | A mouth is chosen under "Which would you trust?" | A positive weight for the mouth. |
| H4 | Settling generalizes. Other players choose a final machine over its unselected match, under the question it was built for. | Finals chosen in more than 50% of these pairs. |
| H5 | Trust comes along unselected. Other players choose a "home" final over its match under "Which would you trust?", and rate "home" finals higher on warmth and trust. | More than 50% of these pairs. Positive mean differences in both ratings. |

H2 follows the baby schema (Lorenz, 1943; Glocker et al., 2009). H3 follows Kalegina et al. (2018), where rendered robot faces without a mouth were rated less trustworthy. H5 is the by-product pattern Dale (2017) draws from the fox experiment.

One question has no predicted direction: how often the machine designed from the fitted model is chosen over players' finals. A rate above 50% would support a preference that adds up feature by feature. A rate below 50% would point to an ideal point inside the design space.

## Design

Each participant plays alone on their own phone or laptop, through a personal link that carries their code. Sessions are not supervised.

**Part 1: four runs.** A run asks one question from start to end, and every duel shows two machines. A run has four stages:

1. Sort: 10 duels over 20 random founders, each shown once.
2. Build: three rounds of 4 new machines, each built from two machines the participant chose and tested in one duel. Mutation shrinks each round.
3. Final test: one machine stays until it wins three duels in a row.
4. The game asks "Is this the one?" Yes ends the run. No continues the final test, up to 36 duels in all.

Each participant plays each question twice, in the order A, B, B, A. A hash of the participant code sets which question is A.

**Part 2: the second visit.** Once at least 6 finals per question exist from other participants, a participant makes 24 picks between machines they did not build, then rates 8 machines.

| Pair | Per question | Used for |
| --- | --- | --- |
| A final against its match, under the question it was built for | 4 | H4 |
| A final built for the other question against its match | 4 | H5 |
| The model machine against a final | 2 | The open question |
| A final against a final | 2 | A shared ranking |

A match is a random machine drawn from the same vault locker as its final, so it is matched on the two descriptors and nobody has seen it before. The model machine is designed from a model fitted on the Part 1 picks of the other participants available at the time of the visit.

**Held identical in every duel:** the two rigs, their lighting and size, and the wording of the question. The screen side of each machine is random. No machine is labelled, and a participant never sees their own machines in Part 2. The gallery of all final machines opens only after a participant's second visit.

## Participants and stopping rule

The target is 15 to 20 adults aged 18 or older, recruited one by one from Minerva students and other adults the researcher knows, each sent a personal link. The minimum for analysis is 10.

- **Part 1 stops** when 20 participants have finished four runs, or on 31 January 2027, whichever comes first.
- **Part 2 stops** when every Part 1 participant has been invited once, or on 28 February 2027.
- **One interim report** is planned for the Full Draft in December 2026. It uses the Part 1 records that exist then, is labelled interim, and changes neither the stopping rule nor the analysis.

A sample of this size makes the study exploratory. Every result is reported as an estimate with a 95% interval, and no claim rests on a p-value alone.

## Measures

- **Each Part 1 pick:** the two machines (28 genes each, on 0 to 1), which was chosen, screen side, response time, time of the pick, question, stage, build round and participant code.
- **Each run:** the final machine, whether the participant confirmed it or the run reached 36 duels, the number of duels, and each answer to "Is this the one?"
- **Each Part 2 pick:** the two machines, the kind of each (final, match or model), the question each final was built for, which was chosen, screen side and response time.
- **Each rating:** the six warmth items of the Robotic Social Attributes Scale (Carpinella et al., 2017), each from 1 to 9, and one trust item from 1 to 7. Each participant rates 4 "home" finals and their 4 matches.

No names, ages, genders or other personal details are recorded.

## Analysis plan

**The model.** For each question, a Bradley-Terry model whose strengths are built from features. The chance that the left machine is chosen is the logistic function of b + w · (x left − x right). Here x holds the 28 genes centred at 0.5, w holds one weight per gene, and b is a side bias. It is fitted by maximum likelihood with an L2 penalty of 1 on w and none on b. The penalty is fixed in advance.

| Hypothesis | Test | Reported as |
| --- | --- | --- |
| H1 | The model is fitted on all participants but one and predicts that participant's Part 1 picks, for each participant in turn. | Accuracy against 50% and the 60% target |
| H2, H3 | Sign of each of the five named weights in the model fitted on all Part 1 picks. | Each weight, with Holm correction across the five |
| H4 | Share of "same" pairs in which the final is chosen. | Share against 50% |
| H5, picks | Share of pairs with a "home" final under the trust question in which the final is chosen. | Share against 50% |
| H5, ratings | Each judge's mean rating of finals minus their mean rating of matches, for warmth and for trust. | Mean difference and standardised difference |

**Baselines.** Held-out accuracy is reported beside two simpler predictors under the same validation: chance at 50%, and a baby-schema model that uses only eye size, eye height, head roundness and body size. The difference between the full model and the baby-schema model is reported with its interval.

**Sensitivity.** For each feature, the report gives the change in the chance of being picked when that feature moves from its low end to its high end with the others held at the middle, with a 95% interval.

**Uncertainty.** Every estimate carries a 95% interval from a bootstrap that resamples participants, 2,000 draws. Picks from one person are never treated as independent.

**Decision rules.** H1 is supported when the interval for accuracy lies above 50%, and the target is met when the estimate is 60% or more. A weight in H2 or H3 is supported when its corrected interval excludes zero in the predicted direction. H4 and H5 are supported when the interval lies above 50%, or above zero for the ratings.

**Scores.** Warmth is the mean of its six items. The model machine's rate and the ranking of finals are reported with intervals and no test.

A result that goes against a prediction is reported as found.

## Exclusions

These rules are set before any data:

- Records under codes that start with TEST or DEMO are left out.
- Runs made with any engine version other than 2.3.0 are left out.
- Picks made in under 300 ms are left out as accidental.
- A run is left out when the same screen side was chosen in 90% or more of its picks.
- All records of a participant who asks for deletion are removed.

Runs that reach 36 duels without a confirmed machine are kept and flagged, and their share is reported. An unfinished second visit contributes the picks and ratings it contains, and nothing is filled in.

## Exploratory analyses

These are reported as exploratory, with no hypothesis:

- Weights for the features not named in H2 and H3, and differences in weights between the two questions.
- Whether a participant's two runs under one question end on similar machines. The distance between their two finals is compared with the distance between finals of different participants.
- Response time by stage of the run.
- How often a participant answers "Keep looking", and what changes afterwards.
- The model machine's rate against finals, and the ranking of finals.

Two robustness checks are reported with the main results. Both were added on 9 December 2026, after one participant had finished and before any data were examined.

- **Random pairs only.** The feature weights are refitted on the Sort picks alone, where the two machines are random, and compared with the weights from all picks. After the Sort stage the machines shown depend on earlier choices, which can distort the weights.
- **Random players.** Simulated players who pick at random are run through the same game. The number of picks they need before three wins in a row is compared with the real players' number.

## Changes from the project brief

| Brief | This plan | Reason |
| --- | --- | --- |
| Two lineages shared by all participants, 40 picks per session | Four runs per participant, each settling on one machine | The advisor asked that the process follow each person to a settled choice |
| 20 genes | 28 genes | Richer machine forms, fixed before any data |
| At least ten generations per lineage | Per run: founders, three build rounds, and machines built in the final test | Follows from per-person runs |
| Study 2 as ratings on the Godspeed and RoSAS scales | A second visit with picks and ratings: RoSAS warmth and one trust item | Picks use the same task as Part 1 and test H4 and H5 directly. Fewer items keep the visit near 8 minutes |
| Both studies finished in the fall | Part 1 from December 2026, Part 2 by February 2027 | Ethics approval arrived in December 2026 |
