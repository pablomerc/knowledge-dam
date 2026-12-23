# Python

## The list that remembers
puzzle, starting out

```python
def add(item, seen=[]):
    seen.append(item)
    return seen

add(1)
print(add(2))
```

What does this print, and why? How would you fix it?

### Answer
It prints [1, 2]. The default list is created once, when the function is defined, and shared by all calls. Use seen=None and create a new list inside the function.

### Proof
```python
def add(item, seen=[]):
    seen.append(item)
    return seen
add(1)
assert add(2) == [1, 2]
```

## Three functions, one variable
puzzle, comfortable

```python
fns = [lambda x: x * i for i in range(3)]
print([f(10) for f in fns])
```

What does this print? Change one small thing so that it prints `[0, 10, 20]`.

### Answer
It prints [20, 20, 20]. The lambdas look up i when they are called, and by then the loop has finished with i = 2. Bind it at definition time with a default argument: lambda x, i=i: x * i.

### Proof
```python
assert [f(10) for f in [lambda x: x * i for i in range(3)]] == [20, 20, 20]
assert [f(10) for f in [lambda x, i=i: x * i for i in range(3)]] == [0, 10, 20]
```

## The grid that changes together
puzzle, starting out

```python
grid = [[0] * 3] * 2
grid[0][0] = 1
print(grid)
```

What does this print, and how do you make a grid with independent rows?

### Answer
It prints [[1, 0, 0], [1, 0, 0]]. The outer * 2 repeats a reference to the same inner list. Use [[0] * 3 for _ in range(2)]. The inner [0] * 3 is fine, because numbers cannot be changed in place.

### Proof
```python
grid = [[0] * 3] * 2
grid[0][0] = 1
assert grid == [[1, 0, 0], [1, 0, 0]]
```

## Mean of a generator
puzzle, comfortable

```python
losses = (x / 10 for x in [1, 2, 3])
total = sum(losses)
count = len(list(losses))
print(total, count)
```

What is `count`, and how could this bite you in a training script?

### Answer
count is 0. A generator can be read only once, and sum already used it up. In a script, a data loader or a filter written as a generator gives nothing on the second epoch, often without an error. Make it a list, or create the generator again.

### Proof
```python
losses = (x / 10 for x in [1, 2, 3])
total = sum(losses)
assert len(list(losses)) == 0
```

## The samples that vanished
puzzle, comfortable

```python
inputs = ["a", "b", "c", "d"]
labels = [0, 1, 0]
pairs = list(zip(inputs, labels))
print(len(pairs))
```

What does this print? Why is that dangerous in a data pipeline, and what would you write instead?

### Answer
It prints 3. zip stops at the shortest input and says nothing, so "d" silently disappears. Check that the lengths are equal, or use zip(inputs, labels, strict=True) in Python 3.10 or later, which raises an error.

### Proof
```python
assert len(list(zip(["a", "b", "c", "d"], [0, 1, 0]))) == 3
```

## Adding ten tenths
puzzle, starting out

```python
total = 0.0
for _ in range(10):
    total += 0.1
print(total == 1.0)
```

True or False? How should you compare numbers like these?

### Answer
False: total is 0.9999999999999999. 0.1 has no exact binary form, and the small errors add up. Compare with a tolerance, such as math.isclose(total, 1.0) or abs(total - 1.0) < 1e-9. math.fsum adds more precisely.

### Proof
```python
total = 0.0
for _ in range(10):
    total += 0.1
assert total != 1.0 and abs(total - 1.0) < 1e-9
```

## Same object or same value?
puzzle, comfortable

```python
config = {"lr": 0.1, "layers": [64, 64]}
trial = config.copy()
trial["lr"] = 0.01
trial["layers"].append(32)
print(config)
```

What does this print?

### Answer
It prints {'lr': 0.1, 'layers': [64, 64, 32]}. copy() is shallow: the new dictionary has its own keys, but both point to the same inner list. Use copy.deepcopy(config) when a config holds lists or dictionaries.

### Proof
```python
config = {"lr": 0.1, "layers": [64, 64]}
trial = config.copy()
trial["lr"] = 0.01
trial["layers"].append(32)
assert config == {"lr": 0.1, "layers": [64, 64, 32]}
```

## Threads or processes?
concept, comfortable

You speed up a data pipeline in standard Python. One part downloads files, the other does heavy calculations written in pure Python.

For which part do threads help, for which do you need processes, and why?

### Answer
Threads help with downloading, because a thread that waits for the network releases the global interpreter lock (GIL) and others can run. Pure Python calculations hold the lock, so threads take turns and gain nothing: use processes, which cost more memory and need data to be copied between them. NumPy and PyTorch release the lock during many operations, so threads can help there. Newer free-threaded builds of Python remove the lock, but they are not the default.

## Same seed, different result
concept, comfortable

You call `random.seed(0)` at the top of your training script, and two runs still give different results.

Name at least three things that could cause this.

### Answer
Other libraries have their own random state (NumPy, PyTorch, JAX keys). Data loader workers may be seeded separately. Some GPU operations are not deterministic, and parallel sums depend on order. Iterating over a set of strings can change between runs, because string hashing is randomised unless PYTHONHASHSEED is set. File listings such as os.listdir come in no fixed order. Library versions or hardware may differ.

## Cutting data into batches
function, starting out

Write `batches(items, size, drop_last=False)`. It returns a list of lists with `size` items each. The last one may be shorter, unless `drop_last` is true.

### Starter
```python
def batches(items, size, drop_last=False):
    # your code here
```

### Checks
```python
assert batches([1, 2, 3, 4, 5], 2) == [[1, 2], [3, 4], [5]]
assert batches([1, 2, 3, 4, 5], 2, drop_last=True) == [[1, 2], [3, 4]]
assert batches([1, 2], 2, drop_last=True) == [[1, 2]]
assert batches([], 3) == []
```

### Solution
```python
def batches(items, size, drop_last=False):
    out = [items[i:i + size] for i in range(0, len(items), size)]
    if drop_last and out and len(out[-1]) < size:
        out.pop()
    return out
```

### Answer
Slices that run past the end are simply shorter, so no special case is needed for the last batch. Check its length before dropping it: a full last batch must stay.

## Merging two configs
function, comfortable

Write `merge_config(base, changes)`. It returns a new dictionary with the values of `changes` on top of `base`. Nested dictionaries are merged, not replaced, and neither input is changed.

### Starter
```python
def merge_config(base, changes):
    # your code here
```

### Checks
```python
base = {"lr": 0.1, "model": {"layers": 2, "size": 64}}
assert merge_config(base, {"lr": 0.01}) == {"lr": 0.01, "model": {"layers": 2, "size": 64}}
assert merge_config(base, {"model": {"size": 128}}) == {"lr": 0.1, "model": {"layers": 2, "size": 128}}
assert merge_config(base, {"seed": 1})["seed"] == 1
assert base == {"lr": 0.1, "model": {"layers": 2, "size": 64}}
```

### Solution
```python
def merge_config(base, changes):
    merged = dict(base)
    for key, value in changes.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = merge_config(merged[key], value)
        else:
            merged[key] = value
    return merged
```

### Answer
The function calls itself for nested dictionaries. {**base, **changes} alone would replace the whole "model" part and lose "layers".

## Smoothing a loss curve
function, starting out

Write `moving_average(values, window)`. Each result is the mean of the current value and up to `window - 1` values before it, so the output is as long as the input.

### Starter
```python
def moving_average(values, window):
    # your code here
```

### Checks
```python
assert moving_average([1, 2, 3, 4], 2) == [1.0, 1.5, 2.5, 3.5]
assert moving_average([5, 5, 5], 10) == [5.0, 5.0, 5.0]
assert moving_average([1, 2, 3], 1) == [1.0, 2.0, 3.0]
```

### Solution
```python
def moving_average(values, window):
    out = []
    for i in range(len(values)):
        part = values[max(0, i + 1 - window):i + 1]
        out.append(sum(part) / len(part))
    return out
```

### Answer
The first few windows are shorter, so divide by the real length and not by `window`. max(0, ...) matters, because a negative start would count from the end of the list.

## Reading a training log
function, comfortable

Write `losses(log)`. It takes the text of a log and returns a dictionary from step to loss, for lines such as `step 20 | loss 1.25 | lr 0.001`. Other lines are ignored.

### Starter
```python
import re

def losses(log):
    # your code here
```

### Checks
```python
assert losses("step 10 | loss 1.5\nstep 20 | loss 1.25 | lr 0.001") == {10: 1.5, 20: 1.25}
assert losses("starting up\nsaved checkpoint at step 5") == {}
assert losses("step 3 | loss 2e-05") == {3: 2e-05}
```

### Solution
```python
import re

def losses(log):
    found = re.findall(r"step (\d+) \| loss (\S+)", log)
    return {int(step): float(loss) for step, loss in found}
```

### Answer
\S+ picks up forms such as 2e-05 and nan, which a pattern like \d+\.\d+ would miss.

## Overlapping windows
function, starting out

Long texts are often cut into overlapping pieces.

Write `windows(tokens, size, stride)`. It returns every full window of `size` tokens, starting every `stride` tokens. Leave out windows that would be too short.

### Starter
```python
def windows(tokens, size, stride):
    # your code here
```

### Checks
```python
assert windows([1, 2, 3, 4, 5], 3, 1) == [[1, 2, 3], [2, 3, 4], [3, 4, 5]]
assert windows([1, 2, 3, 4, 5], 2, 2) == [[1, 2], [3, 4]]
assert windows([1, 2], 3, 1) == []
```

### Solution
```python
def windows(tokens, size, stride):
    return [tokens[i:i + size] for i in range(0, len(tokens) - size + 1, stride)]
```

### Answer
The last start is len(tokens) - size, so the range must end one after it. Leaving out the + 1 loses the final window.

## Flattening a nested list
function, comfortable

Write `flatten(x)`. It takes a list that can hold numbers and other lists, nested to any depth, and returns one flat list in the same order.

### Starter
```python
def flatten(x):
    # your code here
```

### Checks
```python
assert flatten([1, [2, [3, 4]], 5]) == [1, 2, 3, 4, 5]
assert flatten([]) == []
assert flatten([[], [[]]]) == []
assert flatten([[[7]]]) == [7]
```

### Solution
```python
def flatten(x):
    out = []
    for item in x:
        if isinstance(item, list):
            out.extend(flatten(item))
        else:
            out.append(item)
    return out
```

### Answer
extend adds the items of the inner result, append adds a single one. Mixing them up is the usual mistake. JAX's tree functions use the same idea for nested parameters.

## Mean and variance on the fly
component, advanced

You see millions of numbers one at a time and cannot keep them all.

Write a class `RunningStats` with `update(x)`, `mean` and `variance` (divide by n, and give 0.0 before any data). Keep only a few numbers in memory, and avoid summing up squares, which loses precision for large values.

### Starter
```python
class RunningStats:
    def __init__(self):
        # your code here
```

### Checks
```python
s = RunningStats()
assert s.variance == 0.0
for x in [2.0, 4.0, 4.0, 4.0, 5.0, 5.0, 7.0, 9.0]: s.update(x)
assert abs(s.mean - 5.0) < 1e-9
assert abs(s.variance - 4.0) < 1e-9
big = RunningStats()
for x in [1e9 + 1, 1e9 + 2, 1e9 + 3]: big.update(x)
assert abs(big.variance - 2 / 3) < 1e-6
```

### Solution
```python
class RunningStats:
    def __init__(self):
        self.n, self.mean, self.spread = 0, 0.0, 0.0

    def update(self, x):
        self.n += 1
        before = x - self.mean
        self.mean += before / self.n
        self.spread += before * (x - self.mean)

    @property
    def variance(self):
        return self.spread / self.n if self.n else 0.0
```

### Answer
This is Welford's method. It uses the distance to the mean before and after the update. BatchNorm and observation normalisation in reinforcement learning keep running statistics too.

## Remembering recent results
component, comfortable

Write a class `LRUCache(size)` with `get(key)`, which returns the value or None, and `put(key, value)`. When it is full, it forgets the item that was used longest ago. Both `get` and `put` count as using an item.

### Starter
```python
class LRUCache:
    def __init__(self, size):
        # your code here
```

### Checks
```python
c = LRUCache(2)
c.put("a", 1); c.put("b", 2)
assert c.get("a") == 1
c.put("c", 3)
assert c.get("b") is None
assert c.get("a") == 1 and c.get("c") == 3
c.put("a", 10)
assert c.get("a") == 10
```

### Solution
```python
class LRUCache:
    def __init__(self, size):
        self.size, self.items = size, {}

    def get(self, key):
        if key not in self.items:
            return None
        self.items[key] = self.items.pop(key)
        return self.items[key]

    def put(self, key, value):
        self.items.pop(key, None)
        self.items[key] = value
        if len(self.items) > self.size:
            self.items.pop(next(iter(self.items)))
```

### Answer
Dictionaries keep the order of insertion, so taking an item out and putting it back moves it to the end, and the first key is the oldest. collections.OrderedDict and functools.lru_cache are the ready-made versions.

## Settings from the command line
component, comfortable

Write `parse_overrides(args)`. It turns `["lr=0.01", "model.layers=4", "debug=true", "name=run1"]` into a nested dictionary:

- a dot in the name means nesting
- values become int, float, or True/False where that fits, and stay text otherwise

### Starter
```python
def parse_overrides(args):
    # your code here
```

### Checks
```python
assert parse_overrides(["lr=0.01"]) == {"lr": 0.01}
assert parse_overrides(["model.layers=4", "model.size=64"]) == {"model": {"layers": 4, "size": 64}}
assert parse_overrides(["debug=true", "amp=false"]) == {"debug": True, "amp": False}
assert parse_overrides(["name=run1", "note=a=b"]) == {"name": "run1", "note": "a=b"}
assert type(parse_overrides(["n=4"])["n"]) is int
```

### Solution
```python
def convert(text):
    if text.lower() in ("true", "false"):
        return text.lower() == "true"
    for kind in (int, float):
        try:
            return kind(text)
        except ValueError:
            pass
    return text

def parse_overrides(args):
    config = {}
    for arg in args:
        name, value = arg.split("=", 1)
        *path, last = name.split(".")
        place = config
        for part in path:
            place = place.setdefault(part, {})
        place[last] = convert(value)
    return config
```

### Answer
Try int before float, or 4 becomes 4.0. bool("false") is True, so true and false need their own case. split("=", 1) keeps later equals signs in the value.

## A small data loader
build, comfortable

Write a class `Loader(data, size, shuffle=False, seed=0)`:

- `for batch in loader` gives lists of up to `size` items and can be repeated for several epochs
- `len(loader)` is the number of batches
- with `shuffle`, each epoch has a new order, but two loaders with the same seed give the same sequence of epochs
- the original data is never changed

### Starter
```python
import random

class Loader:
    def __init__(self, data, size, shuffle=False, seed=0):
        # your code here
```

### Checks
```python
data = list(range(10))
plain = Loader(data, 4)
assert [b for b in plain] == [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]
assert len(plain) == 3 and len(list(plain)) == 3
one, two = Loader(data, 4, shuffle=True, seed=1), Loader(data, 4, shuffle=True, seed=1)
first, second = list(one), list(one)
assert first != second
assert sorted(x for b in first for x in b) == data
assert [first, second] == [list(two), list(two)]
assert data == list(range(10))
```

### Solution
```python
import random

class Loader:
    def __init__(self, data, size, shuffle=False, seed=0):
        self.data, self.size, self.shuffle = data, size, shuffle
        self.rng = random.Random(seed)

    def __len__(self):
        return (len(self.data) + self.size - 1) // self.size

    def __iter__(self):
        order = list(range(len(self.data)))
        if self.shuffle:
            self.rng.shuffle(order)
        for i in range(0, len(order), self.size):
            yield [self.data[j] for j in order[i:i + self.size]]
```

### Answer
Shuffle a list of indices and not the data. The random generator is created once, in __init__: creating it in __iter__ would give every epoch the same order, and using the global one would let other code change the result.
