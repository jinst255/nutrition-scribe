#!/usr/bin/env python3
"""Fictional demo log for screenshots and emulator checks (never anyone's real food).

Writes SQL for the app's database: ten days of ordinary meals ending today.
    python3 tools/demo_seed.py > /tmp/seed.sql
    adb shell run-as com.nutritionscribe sqlite3 databases/protein-scribe.db < /tmp/seed.sql
Debug builds only (run-as). Force-stop the app first and reopen it after.
"""
import random, time, uuid, datetime

MEALS = {
    "breakfast": [("Greek yogurt with blueberries and granola", 320, 24, 38, 8, 4, 22), ("Two eggs, toast and an orange", 390, 19, 42, 15, 6, 14),
                  ("Oatmeal with peanut butter and banana", 430, 14, 62, 15, 8, 18), ("Protein shake with milk", 280, 38, 14, 7, 1, 12)],
    "lunch": [("Chicken burrito bowl with rice, beans and salsa", 640, 42, 71, 18, 13, 6), ("Turkey sandwich on wheat with an apple", 480, 31, 58, 12, 9, 21),
              ("Lentil soup and a side salad", 410, 21, 52, 12, 16, 9), ("Tuna salad wrap and baby carrots", 450, 33, 39, 17, 7, 8)],
    "dinner": [("Salmon, roasted potatoes and green beans", 620, 41, 48, 26, 7, 5), ("Spaghetti with meat sauce", 680, 34, 82, 21, 7, 12),
               ("Stir-fried tofu with vegetables and rice", 560, 27, 72, 17, 6, 10), ("Grilled chicken, quinoa and broccoli", 540, 49, 46, 15, 9, 4)],
    "snack": [("Apple with two tablespoons of peanut butter", 280, 8, 31, 16, 7, 21), ("String cheese and almonds", 230, 13, 6, 18, 3, 2),
              ("Cottage cheese with pineapple", 190, 20, 19, 3, 1, 16), ("Banana", 105, 1, 27, 0, 3, 14)],
}
HOURS = {"breakfast": 8, "lunch": 12, "dinner": 18, "snack": 15}

def q(s): return "'" + s.replace("'", "''") + "'"

def main():
    random.seed(11)
    today = datetime.date.today()
    print("BEGIN;")
    for back in range(9, -1, -1):
        day = today - datetime.timedelta(days=back)
        meals = ["breakfast", "lunch", "snack", "dinner"] if back else ["breakfast", "lunch", "snack"]
        for m in meals:
            name, kcal, p, c, f, fiber, sugar = random.choice(MEALS[m])
            ts = int(datetime.datetime(day.year, day.month, day.day, HOURS[m], random.randint(0, 50)).timestamp() * 1000)
            eid = str(uuid.uuid4())
            src = random.choice(["usda", "usda", "manual"])
            print(f"INSERT INTO entries (id,timestampEpochMillis,rawText,name,isFixedFood,source,confidence,detailCompacted) VALUES "
                  f"({q(eid)},{ts},{q(name.lower())},{q(name)},0,{q(src)},'ESTIMATED',0);")
            sodium = random.randint(150, 900)
            for metric, amt in (("calories", kcal), ("protein", p), ("carbs", c), ("fat", f), ("fiber", fiber), ("sugar", sugar), ("sodium", sodium)):
                print(f"INSERT INTO entry_nutrient (entryId,metric,amount) VALUES ({q(eid)},{q(metric)},{amt});")
    print("COMMIT;")

if __name__ == "__main__":
    main()
