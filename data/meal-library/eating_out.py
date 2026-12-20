"""
Eating-out presets: top UAE chains.

McDONALD'S rows are official UAE values, read from mcdonalds.com/ae on
2026-12-20 (their nutrition API, country=AE). Row:
  (name, meals, serving, grams, kcal, protein, carbs, fat, fiber, product page slug)

All other chains are ESTIMATES: typical published values for the same item
outside the UAE (UAE apps show calories but the macros aren't readable
online). Calories are worked out from the macros. Row:
  (chain, name, meals, serving, grams, protein, carbs, fat, fiber)
Each one should be checked against the chain's UAE app before launch.
"""

MCD_SOURCE_DATE = "2026-12-20"
MCD_URL = "https://www.mcdonalds.com/ae/en-ae/product/{slug}.html"

MCDONALDS = [
    ("Big Mac", "LD", "1 burger", 224, 564, 23, 46, 30, 2, "big-mac"),
    ("Big Tasty", "LD", "1 burger", 351, 793, 44, 60, 43, 5, "big-tasty"),
    ("Quarter Pounder with Cheese", "LD", "1 burger", 206, 536, 33, 41, 27, 2, "quarter-pounder-with-cheese"),
    ("Double Cheeseburger", "LD", "1 burger", 169, 450, 21, 34, 24, 1, "double-cheese-burger"),
    ("Cheeseburger", "LDS", "1 burger", 116, 305, 13, 32, 13, 1, "cheeseburger"),
    ("McChicken", "LD", "1 burger", 182, 428, 18, 48, 18, 2, "mcchicken"),
    ("Spicy McChicken", "LD", "1 burger", 194, 468, 21, 47, 21, 2, "spicy-mcchicken"),
    ("McArabia Chicken", "LD", "1 sandwich", 258, 562, 29, 56, 25, 5, "mcarabia-chicken"),
    ("McCrispy", "LD", "1 burger", 217, 619, 28, 58, 30, 3, "mccrispy"),
    ("Spicy McCrispy", "LD", "1 burger", 217, 561, 29, 60, 24, 3, "spicy-mccrispy"),
    ("Chicken McNuggets (4 pieces)", "LDS", "4 pieces", 63, 153, 10, 10, 8, 1, "chicken-mcnuggets-4-pieces"),
    ("Chicken McWings (4 pieces)", "LDS", "4 pieces", 144, 435, 26, 25, 26, 3, "4-pcs-chicken-mcwings"),
    ("Filet-O-Fish", "LD", "1 burger", 138, 337, 15, 40, 13, 1, "filet-o-fish"),
    ("Grand Chicken", "LD", "1 burger", 321, 765, 37, 75, 36, 5, "grand-chicken"),
    ("Chicken Tenders", "LDS", "1 portion", 110, 245, 19, 17, 11, 0, "chicken-tenders"),
    ("Chicken Mac", "LD", "1 burger", 226, 558, 26, 55, 26, 3, "chicken-mac"),
    ("Veggie Burger Deluxe", "LD", "1 burger", 215, 454, 10, 56, 21, 2, "veggie-burger-deluxe"),
    ("Fries (small)", "LDS", "small", 80, 250, 3, 33, 12, 3, "small-fries"),
    ("Hash Browns", "BS", "1 piece", 57, 173, 2, 17, 11, 3, "hashbrowns"),
    ("Egg McMuffin", "B", "1 muffin", 142, 315, 20, 30, 13, 2, "egg-mcmuffin"),
    ("Chicken Sausage McMuffin with Egg", "B", "1 muffin", 174, 373, 25, 30, 17, 2, "sausage-mcmuffin-with-egg"),
    ("Big Breakfast", "B", "1 plate", 211, 431, 29, 28, 18, 3, "big-breakfast"),
    ("Hotcakes (3 pieces)", "B", "3 hotcakes", 144, 302, 8, 48, 8, 2, "hotcakes-3-pieces"),
    ("McFlurry Oreo", "S", "1 cup", 212, 372, 9, 60, 13, 0, "oreo-mcflurry"),
    ("Hot Fudge Sundae", "S", "1 cup", 177, 311, 7, 54, 8, 1, "hot-fudge-sundae"),
    ("Latte (McCafe)", "BS", "1 cup", 312, 164, 9, 13, 9, 0, "latte"),
    ("Chocolate Frappe (McCafe)", "S", "1 cup", 523, 513, 12, 79, 17, 0, "chocolate-frappe"),
]

OTHER_CHAINS = [
    # KFC
    ("KFC", "Zinger sandwich", "LD", "1 sandwich", 190, 27, 45, 25, 3),
    ("KFC", "Mighty Zinger", "LD", "1 sandwich", 300, 45, 52, 38, 3),
    ("KFC", "Twister wrap", "LD", "1 wrap", 230, 24, 48, 22, 3),
    ("KFC", "Fried chicken (2 pieces)", "LD", "2 pieces", 230, 40, 16, 36, 1),
    ("KFC", "Chicken strips (3 pieces)", "LDS", "3 strips", 135, 28, 18, 16, 1),
    ("KFC", "Popcorn chicken (regular)", "S", "regular", 115, 20, 20, 20, 1),
    ("KFC", "Fries (regular)", "LDS", "regular", 115, 4, 42, 16, 4),
    ("KFC", "Coleslaw", "LD", "regular", 100, 1, 14, 10, 2),
    # Albaik
    ("Albaik", "Broasted chicken (4 pieces)", "LD", "4 pieces", 400, 80, 30, 50, 1),
    ("Albaik", "Jumbo shrimp (10 pieces)", "LD", "10 pieces", 200, 20, 45, 25, 2),
    ("Albaik", "Big Baik sandwich", "LD", "1 sandwich", 250, 26, 55, 28, 3),
    ("Albaik", "Fries", "LDS", "1 portion", 120, 4, 40, 15, 4),
    # Pizza Hut
    ("Pizza Hut", "Pepperoni pizza (medium)", "LD", "1 slice", 110, 12, 30, 12, 2),
    ("Pizza Hut", "Margherita pizza (medium)", "LD", "1 slice", 100, 11, 30, 9, 2),
    ("Pizza Hut", "Chicken Supreme pizza (medium)", "LD", "1 slice", 120, 13, 30, 11, 2),
    ("Pizza Hut", "Super Supreme pizza (medium)", "LD", "1 slice", 125, 13, 31, 14, 2),
    ("Pizza Hut", "Garlic bread", "S", "4 pieces", 100, 8, 40, 15, 2),
    # Domino's
    ("Domino's", "Pepperoni pizza (medium)", "LD", "1 slice", 95, 11, 27, 11, 2),
    ("Domino's", "Chicken BBQ pizza (medium)", "LD", "1 slice", 105, 12, 30, 9, 2),
    ("Domino's", "Cheese pizza (medium)", "LD", "1 slice", 90, 10, 27, 9, 2),
    ("Domino's", "Chicken wings", "S", "4 pieces", 120, 24, 2, 16, 0),
    # Papa John's
    ("Papa John's", "Pepperoni pizza (large)", "LD", "1 slice", 125, 13, 38, 14, 2),
    ("Papa John's", "Garden Special pizza (large)", "LD", "1 slice", 125, 10, 38, 10, 3),
    ("Papa John's", "Chicken BBQ pizza (large)", "LD", "1 slice", 130, 14, 40, 10, 2),
    # Burger King
    ("Burger King", "Whopper", "LD", "1 burger", 290, 28, 50, 40, 3),
    ("Burger King", "Whopper Jr", "LD", "1 burger", 160, 15, 30, 20, 2),
    ("Burger King", "Double Whopper", "LD", "1 burger", 375, 48, 50, 55, 3),
    ("Burger King", "Chicken Royale", "LD", "1 burger", 210, 25, 50, 30, 3),
    ("Burger King", "Chicken nuggets (6 pieces)", "LDS", "6 pieces", 100, 14, 15, 16, 1),
    ("Burger King", "Fries (medium)", "LDS", "medium", 115, 4, 45, 17, 4),
    # Hardee's
    ("Hardee's", "Famous Star", "LD", "1 burger", 270, 26, 50, 35, 3),
    ("Hardee's", "Super Star", "LD", "1 burger", 360, 45, 52, 50, 3),
    ("Hardee's", "Mushroom & Swiss", "LD", "1 burger", 250, 34, 40, 30, 2),
    ("Hardee's", "Chicken fillet sandwich", "LD", "1 sandwich", 230, 28, 55, 25, 3),
    ("Hardee's", "Curly fries (medium)", "LDS", "medium", 140, 5, 50, 24, 4),
    # Subway
    ("Subway", "Chicken Teriyaki (6-inch)", "LD", "6-inch sub", 250, 25, 48, 6, 4),
    ("Subway", "Turkey (6-inch)", "LD", "6-inch sub", 220, 18, 46, 4, 4),
    ("Subway", "Tuna (6-inch)", "LD", "6-inch sub", 240, 19, 44, 25, 4),
    ("Subway", "Italian B.M.T. (6-inch)", "LD", "6-inch sub", 230, 19, 45, 18, 4),
    ("Subway", "Chicken Tikka (6-inch)", "LD", "6-inch sub", 240, 24, 46, 6, 4),
    # Popeyes
    ("Popeyes", "Classic chicken sandwich", "LD", "1 sandwich", 230, 28, 50, 40, 2),
    ("Popeyes", "Spicy chicken (2 pieces)", "LD", "2 pieces", 230, 40, 14, 38, 1),
    ("Popeyes", "Chicken tenders (3 pieces)", "LDS", "3 tenders", 160, 35, 25, 20, 1),
    ("Popeyes", "Cajun fries (regular)", "LDS", "regular", 110, 4, 38, 15, 3),
    # Texas Chicken
    ("Texas Chicken", "Fried chicken (2 pieces)", "LD", "2 pieces", 230, 40, 18, 36, 1),
    ("Texas Chicken", "Chicken sandwich", "LD", "1 sandwich", 220, 26, 48, 30, 2),
    ("Texas Chicken", "Honey butter biscuit", "BS", "1 biscuit", 70, 4, 28, 14, 1),
    ("Texas Chicken", "Chicken tenders (3 pieces)", "LDS", "3 tenders", 150, 30, 20, 15, 1),
    # Nando's
    ("Nando's", "Quarter chicken (leg)", "LD", "1/4 chicken", 170, 40, 0, 20, 0),
    ("Nando's", "Half chicken", "LD", "1/2 chicken", 340, 80, 0, 40, 0),
    ("Nando's", "Chicken breast wrap", "LD", "1 wrap", 260, 35, 50, 18, 3),
    ("Nando's", "Peri-peri chips (regular)", "LDS", "regular", 150, 5, 50, 15, 4),
    ("Nando's", "Spicy rice (regular)", "LD", "regular", 200, 5, 55, 6, 2),
    # Five Guys
    ("Five Guys", "Cheeseburger", "LD", "1 burger", 300, 47, 40, 55, 2),
    ("Five Guys", "Little hamburger", "LD", "1 burger", 200, 23, 39, 26, 2),
    ("Five Guys", "Little fries", "LDS", "little", 230, 8, 72, 30, 7),
    # Shake Shack
    ("Shake Shack", "ShackBurger (single)", "LD", "1 burger", 200, 29, 26, 31, 1),
    ("Shake Shack", "Chick'n Shack", "LD", "1 sandwich", 220, 34, 40, 24, 2),
    ("Shake Shack", "Crinkle cut fries", "LDS", "regular", 125, 5, 45, 17, 4),
    ("Shake Shack", "Vanilla shake", "S", "regular", 450, 16, 80, 38, 0),
    # Starbucks
    ("Starbucks", "Caffe latte (grande)", "BS", "grande", 470, 13, 19, 7, 0),
    ("Starbucks", "Caramel macchiato (grande)", "BS", "grande", 470, 10, 35, 7, 0),
    ("Starbucks", "Caramel Frappuccino (grande)", "S", "grande", 470, 5, 54, 15, 0),
    ("Starbucks", "Chocolate croissant", "BS", "1 piece", 80, 6, 35, 20, 2),
    ("Starbucks", "Blueberry muffin", "BS", "1 muffin", 120, 6, 60, 20, 2),
    # Tim Hortons
    ("Tim Hortons", "Iced Capp (medium)", "S", "medium", 400, 5, 45, 12, 0),
    ("Tim Hortons", "Double-double coffee (medium)", "BS", "medium", 400, 4, 24, 8, 0),
    ("Tim Hortons", "Timbits (6 pieces)", "S", "6 pieces", 90, 4, 45, 15, 1),
    ("Tim Hortons", "Chocolate glazed donut", "S", "1 donut", 75, 3, 35, 12, 1),
    ("Tim Hortons", "Egg & cheese breakfast sandwich", "B", "1 sandwich", 150, 15, 30, 18, 1),
    # Jollibee
    ("Jollibee", "Chickenjoy with rice (1 piece)", "LD", "1 piece + rice", 300, 30, 55, 22, 1),
    ("Jollibee", "Jolly Spaghetti", "LD", "regular", 250, 15, 60, 14, 2),
    ("Jollibee", "Yumburger", "LDS", "1 burger", 120, 13, 30, 13, 1),
    ("Jollibee", "Peach mango pie", "S", "1 pie", 85, 3, 35, 12, 1),
    # Operation Falafel
    ("Operation Falafel", "Falafel sandwich", "BLS", "1 sandwich", 220, 12, 55, 18, 7),
    ("Operation Falafel", "Chicken tawook sandwich", "LD", "1 sandwich", 230, 28, 45, 14, 3),
    ("Operation Falafel", "Halloumi sandwich", "BL", "1 sandwich", 200, 20, 45, 22, 3),
    # Zaatar w Zeit
    ("Zaatar w Zeit", "Zaatar wrap", "BS", "1 wrap", 150, 9, 55, 18, 4),
    ("Zaatar w Zeit", "Chicken fajita wrap", "LD", "1 wrap", 300, 35, 60, 25, 4),
    ("Zaatar w Zeit", "Halloumi wrap", "BL", "1 wrap", 200, 20, 45, 22, 3),
    # Gazebo
    ("Gazebo", "Chicken dum biryani", "LD", "1 plate", 450, 38, 95, 28, 3),
    ("Gazebo", "Mutton seekh kebab", "LD", "4 pieces", 200, 34, 6, 34, 1),
    ("Gazebo", "Butter chicken", "LD", "1 bowl", 300, 30, 12, 28, 2),
    ("Gazebo", "Butter naan", "LD", "1 naan", 110, 9, 50, 12, 2),
    ("Gazebo", "Chicken tikka", "LD", "6 pieces", 250, 50, 6, 18, 1),
]
