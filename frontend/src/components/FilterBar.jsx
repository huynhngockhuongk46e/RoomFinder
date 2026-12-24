export default function FilterBar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  filters = [],
  totalCount = 0,
  unitLabel = 'mục',
  onClearAll,
}) {
  const activeChips = [];

  if (searchValue && searchValue.trim()) {
    activeChips.push({
      key: '__search__',
      label: 'Tìm kiếm',
      display: searchValue.trim(),
      onRemove: () => onSearchChange?.(''),
    });
  }

  filters.forEach((filter) => {
    if (filter.hideChip) return;
    if (filter.type === 'date') {
      if (filter.value) {
        activeChips.push({
          key: filter.key,
          label: filter.label,
          display: filter.value,
          onRemove: () => filter.onChange?.(''),
        });
      }
      return;
    }

    const defaultVal = filter.defaultValue ?? 'ALL';
    if (String(filter.value) !== String(defaultVal)) {
      const matched = (filter.options || []).find(
        (opt) => String(opt.value) === String(filter.value),
      );
      activeChips.push({
        key: filter.key,
        label: filter.label,
        display: matched ? matched.label : String(filter.value),
        onRemove: () => filter.onChange?.(defaultVal),
      });
    }
  });

  const isFiltering = activeChips.length > 0;

  return (
    <section className="filter-bar-card" aria-label="Tìm kiếm và lọc">
      <div className="filter-bar-controls">
        <div className="filter-search-box">
          <svg
            className="filter-search-icon"
            viewBox="0 0 24 24"
            width="17"
            height="17"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            className="filter-search-input"
            value={searchValue}
            onChange={(event) => onSearchChange?.(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
        </div>

        {filters.map((filter) => {
          if (filter.type === 'date') {
            const isActive = Boolean(filter.value);
            return (
              <label
                key={filter.key}
                className={`filter-date-pill ${isActive ? 'is-active' : ''}`}
              >
                <span className="filter-select-prefix">{filter.label}:</span>
                <input
                  type="date"
                  className="filter-date-native"
                  aria-label={filter.label}
                  value={filter.value || ''}
                  onChange={(event) => filter.onChange?.(event.target.value)}
                />
              </label>
            );
          }

          const defaultVal = filter.defaultValue ?? 'ALL';
          const isActive =
            !filter.hideChip && String(filter.value) !== String(defaultVal);
          const matchedOption = (filter.options || []).find(
            (opt) => String(opt.value) === String(filter.value),
          );
          const displayLabel = matchedOption
            ? matchedOption.label
            : filter.defaultLabel || 'Tất cả';

          return (
            <label
              key={filter.key}
              className={`filter-select-pill ${isActive ? 'is-active' : ''}`}
            >
              <span className="filter-select-prefix">{filter.label}:</span>
              <strong className="filter-select-value">{displayLabel}</strong>
              <svg
                className="filter-select-chevron"
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
              <select
                className="filter-select-native"
                aria-label={filter.label}
                value={filter.value}
                onChange={(event) => filter.onChange?.(event.target.value)}
              >
                {(filter.options || []).map((opt) => (
                  <option key={String(opt.value)} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>

      <div className="filter-bar-footer">
        <span className="filter-bar-count">
          {isFiltering ? 'Tìm thấy' : 'Hiển thị'}{' '}
          <strong>{totalCount}</strong> {unitLabel}
        </span>

        {isFiltering && (
          <>
            <div className="filter-active-chips">
              {activeChips.map((chip) => (
                <span key={chip.key} className="filter-active-chip">
                  <span>
                    {chip.label}: {chip.display}
                  </span>
                  <button
                    type="button"
                    className="filter-chip-remove"
                    onClick={chip.onRemove}
                    aria-label={`Bỏ lọc ${chip.label}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              className="filter-clear-btn"
              onClick={onClearAll}
            >
              Xóa bộ lọc
            </button>
          </>
        )}
      </div>
    </section>
  );
}
