import sqlite3

def migrate_db():
    conn = sqlite3.connect('surveys.db')
    cursor = conn.cursor()
    try:
        cursor.execute('ALTER TABLE responses ADD COLUMN survey_id TEXT')
        print("Successfully added survey_id column to responses table.")
    except sqlite3.OperationalError:
        print("Column already exists or migration failed.")
    
    # Also create the 'surveys' table if it doesn't exist
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS surveys (
            id TEXT PRIMARY KEY,
            title TEXT,
            schema_json TEXT,
            created_at DATETIME
        )
    ''')
    conn.commit()
    conn.close()

if __name__ == "__main__":
    migrate_db()