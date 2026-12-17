# Technical Debt

- `Match` и `GameMode` ещё требуют дальнейшего разбиения на lifecycle, economy и transport-компоненты
- Phase 3 runtime не имеет нативной Dota-приёмки из-за `D3D10Warp.dll`
- Для запуска Python suite в Git Bash использовать `PATH="/c/Program Files/Git/cmd:$PATH" python -m unittest discover -s scripts/tests`. Без приоритета Git for Windows возможен WinError 5
- Сопоставить эффекты симулятора с фактическим порядком нативных событий после снятия ограничения на запуск
- UI preview не является доказательством Panorama runtime compatibility
- Часть текущих числовых правил Open Gladiators — собственный баланс, а не подтверждённые правила оригинала
- Старые отчёты Phase 2/3 требуют консолидации после завершения офлайн-этапа