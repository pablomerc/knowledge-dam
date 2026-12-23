# PyTorch

## The loss that looks fine
puzzle, comfortable

```python
pred = model(x)      # shape (32, 1)
target = batch["y"]  # shape (32,)
loss = ((pred - target) ** 2).mean()
```

There is no error. What shape is `pred - target`, and what does the model learn from this loss?

### Answer
The shape is (32, 32): (32, 1) and (32,) broadcast against each other, so every prediction is compared with every target. The best the model can do is to predict the mean of the targets for everything. Fix it with pred.squeeze(1) or target.unsqueeze(1), and check shapes before the loss.

### Proof
```python
import torch
assert (torch.zeros(32, 1) - torch.zeros(32)).shape == (32, 32)
```

## Backward, twice
puzzle, starting out

```python
w = torch.tensor(1.0, requires_grad=True)
(3 * w).backward()
(3 * w).backward()
print(w.grad)
```

What does this print? Why does PyTorch work this way, and what do training loops do about it?

### Answer
It prints 6. backward() adds to .grad and does not replace it. That is useful when a weight is used in several places, or to add up gradients over small batches. Training loops therefore call optimizer.zero_grad() for each step.

### Proof
```python
import torch
w = torch.tensor(1.0, requires_grad=True)
(3 * w).backward()
(3 * w).backward()
assert w.grad.item() == 6.0
```

## View after transpose
puzzle, comfortable

```python
x = torch.arange(6).view(2, 3)
y = x.t()
print(y.reshape(-1))
print(y.view(-1))
```

One of the two prints works and the other fails. Which one, and why?

### Answer
reshape works and prints 0, 3, 1, 4, 2, 5. view fails, because after the transpose the numbers no longer lie one after another in memory in that order, and view never copies. reshape copies when it has to. y.contiguous().view(-1) also works.

### Proof
```python
import torch
y = torch.arange(6).view(2, 3).t()
assert y.reshape(-1).tolist() == [0, 3, 1, 4, 2, 5]
try:
    y.view(-1)
    failed = False
except RuntimeError:
    failed = True
assert failed
```

## Picking one score per row
puzzle, comfortable

```python
q = torch.tensor([[1, 2, 3], [4, 5, 6]])
actions = torch.tensor([2, 0])
a = q[:, actions]
b = q[torch.arange(2), actions]
```

What are the shapes and values of `a` and `b`? Which one do you want for "the value of the action taken in each state"?

### Answer
a is [[3, 1], [6, 4]] with shape (2, 2): it takes columns 2 and 0 for every row. b is [3, 4] with shape (2,): one entry per row, which is the one you want. q.gather(1, actions[:, None]) gives the same values with shape (2, 1).

### Proof
```python
import torch
q, actions = torch.tensor([[1, 2, 3], [4, 5, 6]]), torch.tensor([2, 0])
assert q[:, actions].tolist() == [[3, 1], [6, 4]]
assert q[torch.arange(2), actions].tolist() == [3, 4]
```

## Two names, one tensor
puzzle, starting out

```python
x = torch.zeros(3)
y = x[:2]
y += 1
print(x)
```

What does this print? What would change with `y = y + 1` in the third line?

### Answer
It prints [1, 1, 0]. A slice is a view on the same memory, and += changes it in place. y = y + 1 creates a new tensor, so x would stay [0, 0, 0]. Use x[:2].clone() for an independent copy.

### Proof
```python
import torch
x = torch.zeros(3)
y = x[:2]
y += 1
assert x.tolist() == [1, 1, 0]
```

## eval() and no_grad()
concept, starting out

Many scripts use both `model.eval()` and `with torch.no_grad():` when they compute the validation score.

What does each one do, and what goes wrong if you forget one of them?

### Answer
eval() changes how some layers behave: dropout is switched off, and BatchNorm uses its running statistics. Without it the scores are noisy or depend on the batch. no_grad() stops PyTorch from recording operations for gradients. Without it the numbers are right, but it uses more memory and time. Neither replaces the other. Call model.train() again afterwards.

## Softmax before the loss
concept, comfortable

A network ends with a softmax, and its output goes into `nn.CrossEntropyLoss`. It trains, but slowly and to a poor result.

What is wrong, and why is there no error message?

### Answer
CrossEntropyLoss expects raw scores and applies log-softmax itself, so softmax is applied twice. The inputs to the second one all lie between 0 and 1, so the result can never be confident: the loss cannot get close to 0 and the gradients are small. The shapes and types are valid, so nothing fails. Remove the softmax from the model, and apply it only when you need probabilities.

## The slowly growing memory
concept, comfortable

```python
total = 0
for batch in loader:
    loss = step(batch)
    total += loss
```

GPU memory grows with every step until training crashes. Why, and what is the one-word fix?

### Answer
loss is a tensor that is still attached to the graph of its step. Adding it to total keeps every one of those graphs alive. Use total += loss.item(), or loss.detach() to avoid waiting for the GPU on each step.

## Averaging only the real tokens
function, starting out

Sentences in a batch are padded to the same length.

Write `masked_mean(x, mask)`. `x` has shape (B, T, D). `mask` has shape (B, T) with 1 for real tokens and 0 for padding. Return the mean over the real tokens, with shape (B, D).

### Starter
```python
import torch

def masked_mean(x, mask):
    # your code here
```

### Checks
```python
x = torch.tensor([[[2.0], [4.0], [99.0]], [[1.0], [99.0], [99.0]]])
mask = torch.tensor([[1, 1, 0], [1, 0, 0]])
assert masked_mean(x, mask).tolist() == [[3.0], [1.0]]
assert masked_mean(torch.ones(2, 5, 7), torch.ones(2, 5)).shape == (2, 7)
```

### Solution
```python
import torch

def masked_mean(x, mask):
    weights = mask.unsqueeze(-1).to(x.dtype)
    return (x * weights).sum(dim=1) / weights.sum(dim=1).clamp(min=1)
```

### Answer
The mask needs a third dimension to broadcast over D. Divide by the number of real tokens and not by T. The clamp avoids 0 / 0 for a row without tokens.

## A mask for the future
function, starting out

Write `causal_mask(T)`: a boolean tensor of shape (T, T) that is True where row i may look at column j, which means j <= i.

Then write `mask_scores(scores)`, which sets the forbidden entries of a (T, T) tensor to minus infinity.

### Starter
```python
import torch

def causal_mask(T):
    # your code here

def mask_scores(scores):
    # your code here
```

### Checks
```python
assert causal_mask(3).tolist() == [[True, False, False], [True, True, False], [True, True, True]]
assert mask_scores(torch.zeros(3, 3)).softmax(dim=-1)[1].tolist() == [0.5, 0.5, 0.0]
assert mask_scores(torch.ones(2, 2))[1].tolist() == [1.0, 1.0]
```

### Solution
```python
import torch

def causal_mask(T):
    return torch.ones(T, T, dtype=torch.bool).tril()

def mask_scores(scores):
    mask = causal_mask(scores.shape[-1]).to(scores.device)
    return scores.masked_fill(~mask, float("-inf"))
```

### Answer
masked_fill fills where the mask is True, so it needs the opposite of "may look". The mask has to be on the same device as the scores.

## Clipping gradients yourself
function, comfortable

Write `clip_gradients(parameters, max_norm)`. If the norm of all gradients together is larger than `max_norm`, scale every gradient down so that the norm becomes `max_norm`. Return the norm from before.

Don't use `torch.nn.utils`. Skip parameters without a gradient.

### Starter
```python
import torch

def clip_gradients(parameters, max_norm):
    # your code here
```

### Checks
```python
a, b, c = torch.zeros(1, requires_grad=True), torch.zeros(1, requires_grad=True), torch.zeros(1, requires_grad=True)
a.grad, b.grad = torch.tensor([3.0]), torch.tensor([4.0])
assert abs(float(clip_gradients([a, b, c], 1.0)) - 5.0) < 1e-5
assert abs(a.grad.item() - 0.6) < 1e-4
assert abs(b.grad.item() - 0.8) < 1e-4
assert abs(float(clip_gradients([a, b, c], 10.0)) - 1.0) < 1e-4
assert abs(a.grad.item() - 0.6) < 1e-4
```

### Solution
```python
import torch

def clip_gradients(parameters, max_norm):
    grads = [p.grad for p in parameters if p.grad is not None]
    norm = torch.sqrt(sum((g**2).sum() for g in grads))
    if norm > max_norm:
        for g in grads:
            g.mul_(max_norm / norm)
    return norm
```

### Answer
It is one norm over all gradients, so their direction stays the same. Clipping each parameter on its own would change the direction. The scaling has to happen in place.

## Log-probability of what was said
function, comfortable

Write `token_log_probs(logits, tokens)`. `logits` has shape (B, T, V) and `tokens` has shape (B, T). Return the log-probability of each token, with shape (B, T).

This step appears in language model training, in DPO and in policy gradients.

### Starter
```python
import torch

def token_log_probs(logits, tokens):
    # your code here
```

### Checks
```python
assert abs(token_log_probs(torch.zeros(1, 1, 4), torch.tensor([[2]])).item() + 1.3862944) < 1e-5
assert token_log_probs(torch.zeros(2, 5, 9), torch.zeros(2, 5, dtype=torch.long)).shape == (2, 5)
assert token_log_probs(torch.tensor([[[10.0, 0.0], [0.0, 10.0]]]), torch.tensor([[0, 1]])).min() > -0.001
```

### Solution
```python
import torch

def token_log_probs(logits, tokens):
    log_probs = logits.log_softmax(dim=-1)
    return log_probs.gather(-1, tokens.unsqueeze(-1)).squeeze(-1)
```

### Answer
gather needs an index with as many dimensions as the input, so add one and take it away again. Take log_softmax over the vocabulary, which is the last dimension.

## A slow-moving copy
function, comfortable

Many methods keep a second network whose weights follow the first one slowly (target networks, BYOL, EMA weights for diffusion models).

Write `ema_update(target, online, decay)`. For each pair of parameters: target = decay * target + (1 - decay) * online. Change `target` in place, without recording gradients.

### Starter
```python
import torch

def ema_update(target, online, decay):
    # your code here
```

### Checks
```python
target, online = torch.nn.Linear(2, 1), torch.nn.Linear(2, 1)
for p in target.parameters(): torch.nn.init.zeros_(p)
for p in online.parameters(): torch.nn.init.ones_(p)
ema_update(target, online, 0.9)
assert torch.allclose(target.weight, torch.full((1, 2), 0.1))
ema_update(target, online, 0.9)
assert torch.allclose(target.bias, torch.tensor([0.19]))
assert online.weight.tolist() == [[1.0, 1.0]]
```

### Solution
```python
import torch

@torch.no_grad()
def ema_update(target, online, decay):
    for t, o in zip(target.parameters(), online.parameters()):
        t.mul_(decay).add_(o, alpha=1 - decay)
```

### Answer
Without no_grad, changing a parameter in place raises an error. Buffers such as BatchNorm statistics are not in parameters() and need to be copied separately.

## Learning from a teacher
function, advanced

In knowledge distillation a student copies the softened predictions of a teacher.

Write `distill_loss(student, teacher, temperature)`. Both have shape (N, K) and hold raw scores. Return KL(teacher || student) with both softened by the temperature, averaged over the N examples and multiplied by temperature squared. The teacher must get no gradient.

### Starter
```python
import torch
import torch.nn.functional as F

def distill_loss(student, teacher, temperature):
    # your code here
```

### Checks
```python
s, t = torch.tensor([[1.0, 2.0]], requires_grad=True), torch.tensor([[1.0, 2.0]], requires_grad=True)
assert abs(distill_loss(s, t, 2.0).item() - 0.0) < 1e-6
assert abs(distill_loss(torch.zeros(1, 2), torch.tensor([[100.0, 0.0]]), 1.0).item() - 0.6931472) < 1e-5
assert abs(distill_loss(torch.zeros(4, 2), torch.tensor([[100.0, 0.0]] * 4), 1.0).item() - 0.6931472) < 1e-5
distill_loss(s, t + 1.0, 2.0).backward()
assert t.grad is None and s.grad is not None
```

### Solution
```python
import torch
import torch.nn.functional as F

def distill_loss(student, teacher, temperature):
    log_s = F.log_softmax(student / temperature, dim=-1)
    log_t = F.log_softmax(teacher.detach() / temperature, dim=-1)
    return (log_t.exp() * (log_t - log_s)).sum(dim=-1).mean() * temperature**2
```

### Answer
The gradients shrink with 1 / temperature squared, and the factor brings them back to scale. With F.kl_div, the first argument is the student's log-probabilities, and reduction="batchmean" is needed for the right average.

## Multi-head attention
component, comfortable

Write a module `SelfAttention(size, heads)`. The input and output have shape (B, T, size). It is causal: no position sees the future.

You may use `F.scaled_dot_product_attention`, or write the scores and the softmax yourself. The point is to split into heads and join them again.

### Starter
```python
import torch
import torch.nn as nn
import torch.nn.functional as F

class SelfAttention(nn.Module):
    def __init__(self, size, heads):
        super().__init__()
        # your code here

    def forward(self, x):
        # your code here
```

### Checks
```python
torch.manual_seed(0)
layer = SelfAttention(16, 4).eval()
x = torch.randn(2, 6, 16)
assert layer(x).shape == (2, 6, 16)
changed = x.clone(); changed[:, 4:] = 0
assert torch.allclose(layer(x)[:, :4], layer(changed)[:, :4], atol=1e-5)
assert not torch.allclose(layer(x)[:, 5], layer(changed)[:, 5])
```

### Solution
```python
import torch
import torch.nn as nn
import torch.nn.functional as F

class SelfAttention(nn.Module):
    def __init__(self, size, heads):
        super().__init__()
        assert size % heads == 0
        self.heads = heads
        self.qkv = nn.Linear(size, 3 * size, bias=False)
        self.out = nn.Linear(size, size, bias=False)

    def forward(self, x):
        B, T, C = x.shape
        q, k, v = self.qkv(x).chunk(3, dim=-1)
        q, k, v = (t.view(B, T, self.heads, -1).transpose(1, 2) for t in (q, k, v))
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        return self.out(y.transpose(1, 2).reshape(B, T, C))
```

### Answer
Split with view(B, T, heads, size // heads) and then swap T and heads. view(B, heads, T, ...) has the right shape but mixes up tokens. Swap back before joining the heads.

## LayerNorm by hand
component, starting out

Write a module `LayerNorm(size, eps=1e-5)` that gives the same result as `nn.LayerNorm(size)`: normalise over the last dimension, then apply a learned scale (starts at 1) and shift (starts at 0).

### Starter
```python
import torch
import torch.nn as nn

class LayerNorm(nn.Module):
    def __init__(self, size, eps=1e-5):
        super().__init__()
        # your code here

    def forward(self, x):
        # your code here
```

### Checks
```python
torch.manual_seed(0)
x = torch.randn(4, 3, 8)
assert torch.allclose(LayerNorm(8)(x), nn.LayerNorm(8)(x), atol=1e-5)
assert len(list(LayerNorm(8).parameters())) == 2
assert torch.isfinite(LayerNorm(8)(torch.ones(2, 8))).all()
```

### Solution
```python
import torch
import torch.nn as nn

class LayerNorm(nn.Module):
    def __init__(self, size, eps=1e-5):
        super().__init__()
        self.eps = eps
        self.scale = nn.Parameter(torch.ones(size))
        self.shift = nn.Parameter(torch.zeros(size))

    def forward(self, x):
        mean = x.mean(dim=-1, keepdim=True)
        var = x.var(dim=-1, keepdim=True, unbiased=False)
        return self.scale * (x - mean) / torch.sqrt(var + self.eps) + self.shift
```

### Answer
Use the variance that divides by n (unbiased=False), and put eps inside the root. Unlike BatchNorm, it works on each token alone, so it behaves the same in training and at test time.

## A LoRA layer
component, comfortable

Write a module `LoRALinear(base, rank, alpha)` that wraps an `nn.Linear`:

- the original weights are frozen
- output = base(x) + (alpha / rank) * x A^T B^T, where A has shape (rank, in) and B has shape (out, rank)
- at the start the output is exactly that of `base`

### Starter
```python
import torch
import torch.nn as nn

class LoRALinear(nn.Module):
    def __init__(self, base, rank, alpha):
        super().__init__()
        # your code here

    def forward(self, x):
        # your code here
```

### Checks
```python
torch.manual_seed(0)
base = nn.Linear(6, 4)
layer, x = LoRALinear(base, 2, 4.0), torch.randn(3, 6)
assert torch.allclose(layer(x), base(x))
assert sum(p.numel() for p in layer.parameters() if p.requires_grad) == 2 * 6 + 4 * 2
layer(x).pow(2).sum().backward()
assert base.weight.grad is None
assert any(p.grad is not None and p.grad.abs().sum() > 0 for p in layer.parameters() if p.requires_grad)
```

### Solution
```python
import torch
import torch.nn as nn

class LoRALinear(nn.Module):
    def __init__(self, base, rank, alpha):
        super().__init__()
        self.base = base
        for p in self.base.parameters():
            p.requires_grad_(False)
        self.A = nn.Parameter(torch.randn(rank, base.in_features) / rank**0.5)
        self.B = nn.Parameter(torch.zeros(base.out_features, rank))
        self.scale = alpha / rank

    def forward(self, x):
        return self.base(x) + self.scale * (x @ self.A.T @ self.B.T)
```

### Answer
Only B starts at zero. If both A and B were zero, neither would ever get a gradient, because each one's gradient is multiplied by the other.

## Big batches on a small GPU
component, comfortable

Write `train_step(model, optimizer, loss_fn, x, y, pieces)`. It splits the batch into `pieces` equal parts, runs them one after another, and takes one optimiser step. The result should be the same as with the whole batch at once, when `loss_fn` returns a mean.

Return the mean loss as a Python number.

### Starter
```python
import torch

def train_step(model, optimizer, loss_fn, x, y, pieces):
    # your code here
```

### Checks
```python
torch.manual_seed(0)
x, y = torch.randn(8, 3), torch.randn(8, 1)
one, two = torch.nn.Linear(3, 1), torch.nn.Linear(3, 1)
two.load_state_dict(one.state_dict())
mse = torch.nn.functional.mse_loss
l1 = train_step(one, torch.optim.SGD(one.parameters(), lr=0.1), mse, x, y, 1)
l2 = train_step(two, torch.optim.SGD(two.parameters(), lr=0.1), mse, x, y, 4)
assert abs(l1 - l2) < 1e-5
assert torch.allclose(one.weight, two.weight, atol=1e-6)
assert isinstance(l1, float)
```

### Solution
```python
import torch

def train_step(model, optimizer, loss_fn, x, y, pieces):
    optimizer.zero_grad()
    total = 0.0
    for part_x, part_y in zip(x.chunk(pieces), y.chunk(pieces)):
        loss = loss_fn(model(part_x), part_y) / pieces
        loss.backward()
        total += loss.item()
    optimizer.step()
    return total
```

### Answer
Divide each loss by the number of pieces, because the gradients are added up. Leaving that out acts like a larger learning rate. The result is not identical with BatchNorm, which sees smaller batches.

## Teach a network XOR
build, starting out

Write `fit_xor(steps=2000)`: build a small network, train it on the four XOR examples, and return the trained model. Its output should be raw scores of shape (4, 1), where a positive score means 1.

Then think about why a model without a hidden layer could never learn this.

### Starter
```python
import torch
import torch.nn as nn

X = torch.tensor([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
Y = torch.tensor([[0.0], [1.0], [1.0], [0.0]])

def fit_xor(steps=2000):
    torch.manual_seed(0)
    # your code here
```

### Checks
```python
model = fit_xor()
assert model(X).shape == (4, 1)
assert (model(X) > 0).float().tolist() == Y.tolist()
assert nn.functional.binary_cross_entropy_with_logits(model(X), Y).item() < 0.1
```

### Solution
```python
import torch
import torch.nn as nn

X = torch.tensor([[0.0, 0.0], [0.0, 1.0], [1.0, 0.0], [1.0, 1.0]])
Y = torch.tensor([[0.0], [1.0], [1.0], [0.0]])

def fit_xor(steps=2000):
    torch.manual_seed(0)
    model = nn.Sequential(nn.Linear(2, 16), nn.Tanh(), nn.Linear(16, 1))
    optimizer = torch.optim.Adam(model.parameters(), lr=0.01)
    for _ in range(steps):
        loss = nn.functional.binary_cross_entropy_with_logits(model(X), Y)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
    return model
```

### Answer
A linear model splits the plane with one straight line, and no line separates (0,1) and (1,0) from (0,0) and (1,1). The hidden layer with a nonlinearity bends the space first. Without the nonlinearity, two linear layers are still one linear layer.
