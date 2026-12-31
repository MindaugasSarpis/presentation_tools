---
theme: ../slidev
title: Describing Data
titleTemplate: '%s'
look: course-2027
course: Example course
speaker: Example lecturer
courseTerm: Autumn 2027
courseWeek: 3
courseLectures: 5
aimNames:
  data-and-files: efficient work with data and files
colorSchema: dark
layout: cover
aims: [reproducibility, data-and-files]
---

---
layout: section
---

# The **Mean**

The value every reading is compared with.

---

# Three Readings and Their Mean

<div class="grid-2 gap-md">
<div class="card card-primary pad-tight">

## **Readings**

6.8 °C, 7.2 °C and 7.5 °C

</div>
<div class="card card-secondary pad-tight">

## **Mean**

(6.8 + 7.2 + 7.5) / 3 = 7.17 °C

</div>
</div>

---
class: quick-check
hideInToc: true
---

# The Score and ŷ of One **Row**

<div class="card card-primary pad-compact quick-check-card">
<div class="quick-check-task">

x₁ = 20 GeV, x₂ = 50 GeV, with w₁ = −0.03, w₂ = 0.04, b = −0.9: u, ŷ and the label.

</div>
<hr class="quick-check-rule">
<div v-click class="quick-check-answer">

| u | e<sup>−u</sup> | ŷ | Label |
|--|--|--|--|
| −0.6 + 2.0 − 0.9 = 0.5 | 0.607 | 1 ÷ 1.607 = 0.62 | signal |

</div>
</div>

<style>
.quick-check-rule { border: none; border-top: 1px solid var(--hair-strong); margin: 0.7rem 0; }
.quick-check-task p:first-child, .quick-check-answer p:first-child { margin-top: 0; }
</style>

---
layout: section
---

# The **Spread**
