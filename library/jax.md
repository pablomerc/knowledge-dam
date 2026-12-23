# JAX

## Changing one number
puzzle, starting out

```python
x = jnp.zeros(3)
x[0] = 1.0
```

What happens here? How do you get an array with a 1 in the first place, and does `x` itself change?

### Answer
It raises a TypeError, because JAX arrays cannot be changed. Write y = x.at[0].set(1.0). That returns a new array, and x stays all zeros. Inside jit the compiler usually avoids the copy.

### Proof
```python
import jax.numpy as jnp
x = jnp.zeros(3)
try:
    x[0] = 1.0
    failed = False
except TypeError:
    failed = True
y = x.at[0].set(1.0)
assert failed and y.tolist() == [1, 0, 0] and x.tolist() == [0, 0, 0]
```

## The print that stops printing
puzzle, comfortable

```python
@jax.jit
def f(x):
    print("running")
    return x * 2

f(1.0)
f(2.0)
f(jnp.ones(3))
```

How many times is "running" printed, and why?

### Answer
Twice. jit runs the Python code only to trace it, once for each new combination of shapes and types. f(2.0) reuses the compiled version of f(1.0), and the array with shape (3,) needs a new trace. Use jax.debug.print to print on every call.

### Proof
```python
import jax, jax.numpy as jnp
count = []
@jax.jit
def f(x):
    count.append(1)
    return x * 2
f(1.0); f(2.0); f(jnp.ones(3))
assert len(count) == 2
```

## Not so random
puzzle, starting out

```python
key = jax.random.PRNGKey(0)
a = jax.random.normal(key, (2,))
b = jax.random.normal(key, (2,))
```

How do `a` and `b` compare? What should you do to get different numbers?

### Answer
They are identical. JAX has no hidden random state: the same key always gives the same numbers. Split the key first, with k1, k2 = jax.random.split(key), and use each key only once. That makes results repeatable, also across parallel devices.

### Proof
```python
import jax
key = jax.random.PRNGKey(0)
a, b = jax.random.normal(key, (2,)), jax.random.normal(key, (2,))
k1, k2 = jax.random.split(key)
assert a.tolist() == b.tolist()
assert jax.random.normal(k1, (2,)).tolist() != jax.random.normal(k2, (2,)).tolist()
```

## Which axis does vmap take?
puzzle, comfortable

```python
def dot(a, b):
    return jnp.sum(a * b)

A = jnp.ones((5, 3))
b = jnp.ones(3)
out = jax.vmap(dot, in_axes=(0, None))(A, b)
```

What is the shape of `out`? What do the 0 and the None mean?

### Answer
The shape is (5,). The 0 maps over the rows of A, and None passes the whole b to every call. So it computes the product of A with b while dot only ever sees two vectors. Without in_axes, vmap would try to map over b too and fail, because 5 and 3 don't match.

### Proof
```python
import jax, jax.numpy as jnp
out = jax.vmap(lambda a, b: jnp.sum(a * b), in_axes=(0, None))(jnp.ones((5, 3)), jnp.ones(3))
assert out.shape == (5,) and out.tolist() == [3.0] * 5
```

## A gradient of a gradient
puzzle, starting out

```python
f = lambda x: x ** 3
print(jax.grad(jax.grad(f))(2.0))
```

What does this print? What would happen with `f = lambda x: x ** 3` on the input `jnp.array([1.0, 2.0])`?

### Answer
It prints 12, because the second derivative of x**3 is 6x. grad returns a new function, so it can be applied again. With an array input grad raises an error, because it only works for functions that return a single number. Sum the output, or use vmap or jacobian.

### Proof
```python
import jax, jax.numpy as jnp
f = lambda x: x ** 3
assert float(jax.grad(jax.grad(f))(2.0)) == 12.0
try:
    jax.grad(f)(jnp.array([1.0, 2.0]))
    failed = False
except TypeError:
    failed = True
assert failed
```

## Why the if fails
concept, comfortable

```python
@jax.jit
def relu(x):
    if x > 0:
        return x
    return 0.0
```

This works without `jit` and fails with it. Why, and what are two ways to write it?

### Answer
Under jit, x is a tracer that stands for any value of that shape and type, so Python cannot know which branch to take. Use jnp.where(x > 0, x, 0.0), which computes both sides and selects, or jax.lax.cond, which runs only one side. An if on something known while tracing, such as x.shape or an argument marked static, is fine.

## What "pure" means in practice
concept, comfortable

JAX asks for pure functions: the result depends only on the inputs, and nothing outside is changed.

Give two examples of code that breaks this rule and what can go wrong with `jit`, and say how a training loop deals with parameters and random numbers instead.

### Answer
Reading a global variable that changes later: jit keeps the value from the first trace. Appending to a list or changing an attribute inside the function: it happens only while tracing, and may leak tracers. Calling NumPy's random functions: the numbers are fixed into the compiled code. A training loop passes parameters, optimiser state and a random key in as arguments and gets new ones back.

## Gradients, one example at a time
function, comfortable

`loss(w, x, y)` is the squared error of a linear model on a single example.

Write `per_example_grads(w, xs, ys)`: the gradient with respect to `w` for each example, with shape (N, D). Use `grad` and `vmap`, and no loop.

### Starter
```python
import jax
import jax.numpy as jnp

def loss(w, x, y):
    return (jnp.dot(w, x) - y) ** 2

def per_example_grads(w, xs, ys):
    # your code here
```

### Checks
```python
w, xs, ys = jnp.array([1.0, 0.0]), jnp.array([[1.0, 2.0], [3.0, 4.0], [0.0, 1.0]]), jnp.array([0.0, 3.0, 1.0])
assert per_example_grads(w, xs, ys).shape == (3, 2)
assert per_example_grads(w, xs, ys).tolist() == [[2.0, 4.0], [0.0, 0.0], [0.0, -2.0]]
```

### Solution
```python
import jax
import jax.numpy as jnp

def loss(w, x, y):
    return (jnp.dot(w, x) - y) ** 2

def per_example_grads(w, xs, ys):
    return jax.vmap(jax.grad(loss), in_axes=(None, 0, 0))(w, xs, ys)
```

### Answer
grad gives the gradient for one example, and vmap maps it over the examples while w is shared (None). Differentially private training clips these gradients one by one, which the usual averaged gradient does not allow.

## All pairwise distances
function, starting out

Write `pairwise(a, b)`: the squared Euclidean distance between every row of `a` (N, D) and every row of `b` (M, D), with shape (N, M).

Write the distance for two vectors first, then use `vmap` twice.

### Starter
```python
import jax
import jax.numpy as jnp

def pairwise(a, b):
    # your code here
```

### Checks
```python
a, b = jnp.array([[0.0, 0.0], [1.0, 1.0]]), jnp.array([[0.0, 0.0], [3.0, 4.0], [1.0, 0.0]])
assert pairwise(a, b).shape == (2, 3)
assert pairwise(a, b).tolist() == [[0.0, 25.0, 1.0], [2.0, 13.0, 1.0]]
```

### Solution
```python
import jax
import jax.numpy as jnp

def pairwise(a, b):
    dist = lambda x, y: jnp.sum((x - y) ** 2)
    to_all = jax.vmap(dist, in_axes=(None, 0))
    return jax.vmap(to_all, in_axes=(0, None))(a, b)
```

### Answer
The inner vmap compares one x with all of b, and the outer one repeats that for all of a. The order of the two decides whether the result is (N, M) or (M, N).

## A running average without a loop
function, comfortable

Write `ema(xs, decay)` with `jax.lax.scan`. The average starts at 0, and for each x: avg = decay * avg + (1 - decay) * x. Return all the averages.

### Starter
```python
import jax
import jax.numpy as jnp

def ema(xs, decay):
    # your code here
```

### Checks
```python
assert ema(jnp.array([1.0, 1.0, 1.0]), 0.5).tolist() == [0.5, 0.75, 0.875]
assert ema(jnp.array([2.0, 4.0]), 0.0).tolist() == [2.0, 4.0]
assert ema(jnp.zeros(100), 0.9).shape == (100,)
```

### Solution
```python
import jax
import jax.numpy as jnp

def ema(xs, decay):
    def step(avg, x):
        avg = decay * avg + (1 - decay) * x
        return avg, avg
    _, averages = jax.lax.scan(step, 0.0, xs)
    return averages
```

### Answer
The step returns two things: what is carried to the next step, and what is collected. Here they are the same. scan compiles the body once, while a Python loop under jit is unrolled and compiles slowly for long inputs.

## Clipping a tree of gradients
function, advanced

In JAX, parameters and gradients are nested dictionaries (pytrees).

Write `clip_by_global_norm(grads, max_norm)`. If the norm over all leaves together is larger than `max_norm`, scale all leaves so that it becomes `max_norm`. It must work under `jit`, so don't use a Python `if` on the norm.

### Starter
```python
import jax
import jax.numpy as jnp

def clip_by_global_norm(grads, max_norm):
    # your code here
```

### Checks
```python
g = {"w": jnp.array([3.0]), "b": {"x": jnp.array([4.0])}}
out = jax.jit(clip_by_global_norm)(g, 1.0)
assert abs(float(out["w"][0]) - 0.6) < 1e-5
assert abs(float(out["b"]["x"][0]) - 0.8) < 1e-5
assert abs(float(clip_by_global_norm(g, 10.0)["w"][0]) - 3.0) < 1e-5
```

### Solution
```python
import jax
import jax.numpy as jnp

def clip_by_global_norm(grads, max_norm):
    leaves = jax.tree_util.tree_leaves(grads)
    norm = jnp.sqrt(sum(jnp.sum(leaf**2) for leaf in leaves))
    scale = jnp.minimum(1.0, max_norm / jnp.maximum(norm, 1e-12))
    return jax.tree_util.tree_map(lambda leaf: leaf * scale, grads)
```

### Answer
jnp.minimum(1, max_norm / norm) replaces the if. tree_map keeps the nesting, so the result has the same structure as the input. The small lower bound avoids dividing by zero.

## Cross-entropy for a batch
function, starting out

Write `cross_entropy(logits, labels)`. `logits` has shape (N, K) and `labels` has shape (N,) with whole numbers. Return the mean loss. Use `jax.nn.log_softmax`.

### Starter
```python
import jax
import jax.numpy as jnp

def cross_entropy(logits, labels):
    # your code here
```

### Checks
```python
assert abs(float(cross_entropy(jnp.zeros((2, 4)), jnp.array([0, 3]))) - 1.3862944) < 1e-5
assert float(cross_entropy(jnp.array([[20.0, 0.0], [0.0, 20.0]]), jnp.array([0, 1]))) < 1e-5
assert float(cross_entropy(jnp.array([[20.0, 0.0], [0.0, 20.0]]), jnp.array([1, 0]))) > 19
```

### Solution
```python
import jax
import jax.numpy as jnp

def cross_entropy(logits, labels):
    log_probs = jax.nn.log_softmax(logits, axis=-1)
    return -jnp.mean(log_probs[jnp.arange(labels.shape[0]), labels])
```

### Answer
log_probs[:, labels] is the tempting mistake: it picks all label columns for every row. Use a row index too, or jnp.take_along_axis.

## A training step
component, starting out

`params` is a dictionary with `w` of shape (D,) and `b`, a single number.

Write `train_step(params, x, y, lr)` for linear regression with mean squared error. It returns `(new_params, loss)`, takes one step of gradient descent, and works under `jax.jit`.

### Starter
```python
import jax
import jax.numpy as jnp

def loss_fn(params, x, y):
    # your code here

def train_step(params, x, y, lr):
    # your code here
```

### Checks
```python
x, y = jnp.array([[1.0], [2.0]]), jnp.array([3.0, 5.0])
params = {"w": jnp.zeros(1), "b": jnp.array(0.0)}
new, loss = jax.jit(train_step)(params, x, y, 0.1)
assert abs(float(loss) - 17.0) < 1e-5
assert abs(float(new["w"][0]) - 1.3) < 1e-5
assert abs(float(new["b"]) - 0.8) < 1e-5
assert float(params["b"]) == 0.0
```

### Solution
```python
import jax
import jax.numpy as jnp

def loss_fn(params, x, y):
    pred = x @ params["w"] + params["b"]
    return jnp.mean((pred - y) ** 2)

def train_step(params, x, y, lr):
    loss, grads = jax.value_and_grad(loss_fn)(params, x, y)
    new_params = jax.tree_util.tree_map(lambda p, g: p - lr * g, params, grads)
    return new_params, loss
```

### Answer
value_and_grad gives the loss and the gradients in one pass, and the gradients have the same structure as params. The function returns new parameters and leaves the old ones alone.

## Attention for one head, then for all
component, advanced

First write `head(q, k, v)` for one head, where each has shape (T, D). Then use `vmap`, and no reshaping tricks, to get `multi_head(q, k, v)` for inputs of shape (B, H, T, D).

Scale by the square root of D. No mask is needed.

### Starter
```python
import jax
import jax.numpy as jnp

def head(q, k, v):
    # your code here

def multi_head(q, k, v):
    # your code here
```

### Checks
```python
assert jnp.allclose(head(jnp.zeros((2, 4)), jnp.zeros((2, 4)), jnp.array([[1.0] * 4, [3.0] * 4])), 2.0)
x = jax.random.normal(jax.random.PRNGKey(0), (2, 3, 5, 4))
assert multi_head(x, x, x).shape == (2, 3, 5, 4)
assert jnp.allclose(multi_head(x, x, x)[1, 2], head(x[1, 2], x[1, 2], x[1, 2]), atol=1e-5)
```

### Solution
```python
import jax
import jax.numpy as jnp

def head(q, k, v):
    scores = q @ k.T / jnp.sqrt(q.shape[-1])
    return jax.nn.softmax(scores, axis=-1) @ v

def multi_head(q, k, v):
    return jax.vmap(jax.vmap(head))(q, k, v)
```

### Answer
The inner vmap takes away the head axis and the outer one the batch axis, so head can be written and tested for one simple case. The compiler turns it into batched matrix products.

## Train without a Python loop
build, advanced

Write `fit(x, y, lr=0.1, steps=500)` for linear regression, with the whole training loop inside `jax.lax.scan`. Return `(w, losses)`, where `w` has shape (D,) and `losses` holds the loss before each step.

No bias is needed. Wrap it in `jax.jit` (`steps` must be static) or explain why that matters.

### Starter
```python
import jax
import jax.numpy as jnp
from functools import partial

@partial(jax.jit, static_argnames="steps")
def fit(x, y, lr=0.1, steps=500):
    # your code here
```

### Checks
```python
x = jax.random.normal(jax.random.PRNGKey(0), (64, 3))
true = jnp.array([1.0, -2.0, 0.5])
w, losses = fit(x, x @ true)
assert jnp.allclose(w, true, atol=1e-2)
assert losses.shape == (500,)
assert losses[-1] < losses[0]
assert fit(x, x @ true, steps=10)[1].shape == (10,)
```

### Solution
```python
import jax
import jax.numpy as jnp
from functools import partial

@partial(jax.jit, static_argnames="steps")
def fit(x, y, lr=0.1, steps=500):
    def loss_fn(w):
        return jnp.mean((x @ w - y) ** 2)

    def step(w, _):
        loss, grad = jax.value_and_grad(loss_fn)(w)
        return w - lr * grad, loss

    return jax.lax.scan(step, jnp.zeros(x.shape[1]), None, length=steps)
```

### Answer
The weights are the carry, and the losses are collected. steps sets the shape of the output, so it has to be known when the function is compiled, which is what static means. The whole loop runs without going back to Python, which helps most when each step is small.
