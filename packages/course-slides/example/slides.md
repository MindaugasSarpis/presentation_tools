---
theme: ../../style/slidev
colorSchema: dark
routerMode: hash
aspectRatio: 16/9
# The package directory is the addon (Slidev resolves a relative addon against
# the parent of the deck's directory); a deck lists the Python runner beside it.
addons:
  - ./
  - slidev-addon-python-runner
title: slidev-addon-course example
---

# FormulaSteps

<FormulaSteps steps="
  \bar{x} = \frac{x_1 + x_2 + x_3}{N}
  = \frac{2 + 4 + 6}{3}
  = 4
" />

<img class="example-figure" src="/figures/viz_example.svg" alt="a figure" />

---

# QuickCheck

<QuickCheck>
<template #task>

Values 1, 2 and 6: their mean.

</template>
<template #answer>

3: (1 + 2 + 6) ÷ 3 = 9 ÷ 3.

</template>
</QuickCheck>

---

# DataCard

<DataCard id="five-points" deck="example" />

---
class: demo
---

# A demo

<LineSlope class="fig-fill mt-sm" />

---

# Mermaid

```mermaid
flowchart LR
  A[raw file] --> B[clean table]
  B --> C[figure]
  classDef input fill:#123,stroke:#456
  class A input
```

---

# A Python runner

```py {monaco-run} {autorun:false}
for n in range(3):
    print(n, n * n)
```

---

# MCQ

<MCQ
  question="What does `git init` make?"
  :options="['a repository', 'a commit', 'a branch on GitHub']"
  :correct="0"
  explanation="A new, empty repository in the folder."
/>
