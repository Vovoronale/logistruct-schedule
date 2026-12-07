-- Вихідні дані, потрібні для початку роботи (коментар до рядка графіка),
-- і їхній стан: отримано чи ще очікуємо.
ALTER TABLE schedule_items
ADD COLUMN input_data TEXT
CHECK (input_data IS NULL OR length(input_data) <= 1000);

ALTER TABLE schedule_items
ADD COLUMN input_data_status TEXT
CHECK (input_data_status IS NULL OR input_data_status IN ('awaiting', 'received'));
