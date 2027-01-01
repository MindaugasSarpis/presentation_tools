The style files of the data analysis course (github.com/MindaugasSarpis/CERN_lessons_on_data_analysis), branch
`blocks-2027`, commit d270e0df, and `explain3d`'s palette (unchanged from the fixture before, `ff2027-2c8f433`). The
parity test compares the package with them.

- `tokens.css`, `figure-look.css`, `course.css` (the workbook's stylesheet): the generated files must hold their values.
- `style.py`: `mpl/style.py` must be this file but for the paths it reads and writes, and `mpl/lecture.mplstyle` must hold
  its values.
- `cover.vue`, `section.vue`: the 2027 forms of the two layouts in the package.
- `SHA256SUMS`: the files the package carries unchanged, as hash, path in the package, path in the course. One comes
  from a later commit, named after `@`: `course-2027.css` from dc504ffe (blocks-2027, 1 Jan 2027). Its colours stand in
  `looks/course-2027.json` here; the test puts them back before it compares.
- `section.vue` is that of dc504ffe too, which took the lecture's axis out.

When the course changes one of these files, copy it here from the new commit, rename the folder, and the test shows what
the package has to follow.
