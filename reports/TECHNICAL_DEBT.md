# Technical Debt

- `Match` и `GameMode` ещё требуют дальнейшего разбиения на lifecycle, economy и transport-компоненты
- Phase 3 runtime не имеет нативной Dota-приёмки из-за `D3D10Warp.dll`
- Python workspace test не запускает native `git.exe` из Hermes Python (`WinError 5`)
- Боевые generic effects пока изолированы от существующего `CombatCore` до интеграционного теста
- UI preview не является доказательством Panorama runtime compatibility
- Часть текущих числовых правил Open Gladiators — собственный баланс, а не подтверждённые правила оригинала
- Старые отчёты Phase 2/3 требуют консолидации после завершения офлайн-этапа
