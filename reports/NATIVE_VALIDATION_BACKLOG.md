# Native Validation Backlog

Офлайн-этап не заменяет Source 2.

| Подсистема | Сценарий | Ожидаемый результат | Зависимость |
|---|---|---|---|
| Phase 2 | Запустить 10 матчей с seed 21001–21010 | 10/10 POST_GAME, корректный winner и пустые арены | Dota 2, рабочий D3D backend |
| Phase 2 | Повторить 15 combat probes | 15/15 PASS без Lua errors | Dota 2 VScript |
| Phase 3 | Ручная покупка/продажа через HUD | Сервер подтверждает операцию и обновляет snapshot | Dota 2 Panorama |
| Phase 3 | Три оффера, lock, reroll, rarity | Видимое и серверное соответствие | Dota 2 Panorama |
| Combat | Бонусы школ в реальном бою | Core меняет характеристики юнита | Dota 2 engine |
| Cleanup | Повторные дуэли и elimination | Нет сущностей, modifiers и timers после clear | Dota 2 engine |

Текущий Windows-блокер: native Dota завершается с `0xC0000005` в `D3D10Warp.dll` до `P2STATE`. Не запускать повторно до отдельного распоряжения.
