# Проверка офлайн-превью HUD

База `f9d5616`. Точка входа — `tools/ui-preview/index.html`. Сборщик `build.cjs` встраивает `ui-preview.css` и `ui-preview.js`. Инструкции и ручные сценарии приведены в `tools/ui-preview/README.md`.

## Модель

По локальным `hud.ts`, `wire.ts`, `match.ts`, `catalog.ts` и `progression.ts` воспроизведена часть контракта магазина. `GameEvents` поддерживает Subscribe, Unsubscribe и SendCustomGameEventToServer. `og_sync` отдаёт `og_private`. `og_command` передаёт kind, seq, rev и при необходимости slot с единицы или key. Ошибка не меняет деньги, сборку и предложения. Номер новой команды учитывается и при отказе. `CustomNetTables` поддерживает GetTableValue, SubscribeNetTableListener и UnsubscribeNetTableListener для `og_match/state`. Снимки копируются. Приватные данные отделены от общей таблицы.

Сценарии задают начальные очки трёх школ. Покупка добавляет одно очко. Ротация карт детерминирована. Фазы selection, prepare, battle и finished переключаются вручную. Реализованы RU/EN, адаптивная ширина, 1280×720, 1920×1080 и 2560×1080. Задержки команд составляют 0, 800 или 3000 мс.

Ограничения макета — упрощённые карты, состав участников и правила переходов. Нет полного пула, боя, выбора героя и наград. Production HUD не загружается.

## Проверки из корня проекта

- PASS `node tools/ui-preview/build.cjs` — автономный HTML.
- PASS `node addon/tests/ui_preview_smoke.cjs` — прежний контракт превью и запуск.
- PASS `node addon/tests/ui_preview_behavior.cjs` — операции магазина, снимки, отказы, смена фазы при задержке, пороги, сброс, RU/EN и ultrawide. Тест сверяет встроенные версии исходников и запускает скрипты HTML в Node VM с заменой DOM и таймеров.
- NOT TESTED — визуальная проверка в Desktop Preview. К сеансу не подключено окно Hermes Desktop. Тесты не проверяют геометрию браузера или нативный HUD.
